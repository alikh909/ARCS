import { Router } from 'express';
import multer from 'multer';
import { all, one, run, transaction } from '../database/db.mjs';
import { role } from './auth.mjs';
import { simulateAttendance } from '../services/attendance.mjs';
import {
  now, field, requireRule, eligible, enrolled, activeLimit, activeCount, activity, notify,
  notifyEligible, requestQuery, requestJoins, currentQuery, evidenceComplete, detail, markReviewReady,
} from '../services/tutoring.mjs';

export const tutoring = Router();
const simulation = process.env.NODE_ENV !== 'production' && process.env.ENABLE_ATTENDANCE_SIMULATION === '1';
const list = (sql, ...args) => all(sql, ...args).map((row) => ({
  id: row.id, junior: row.junior, senior: row.senior, course: row.course, courseId: row.courseId,
  topic: row.topic, priority: row.priority, status: row.cancelled ? 'Cancelled' : row.status,
  submitted: row.submitted, sessionId: row.sessionId, scheduled: row.scheduled, room: row.room,
  decision: row.decision, reviewed: row.reviewed, complete: evidenceComplete(row),
}));
const current = (id) => one(currentQuery + ' WHERE r.id=?', id);
const sessionQuery = requestQuery + 's.id=?' + requestJoins + ' WHERE s.id IS NOT NULL';
const session = (id) => one(sessionQuery, id);
function authorized(row, user, allowOpen = false) {
  requireRule(row, 'This record could not be found.', 404);
  const permitted = user.role === 'junior' ? row.juniorId === user.id :
    user.role === 'senior' ? row.seniorId === user.id || (allowOpen && row.status === 'Open' && !row.cancelled) :
    row.facultyId === user.id && !row.cancelled && !!row.sessionId;
  requireRule(permitted, 'You do not have access to this record.', 403);
  return row;
}
const kuwaitDate = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0,10);
const validDate = (date) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
const checkedSession = (req) => authorized(session(req.params.id), req.user);
const writableSession = (req) => {
  const row = checkedSession(req);
  requireRule(!row.cancelled && ['Accepted','Awaiting Review'].includes(row.status), 'This session can no longer be changed.', 409);
  return row;
};
tutoring.get('/catalog', (req, res) => res.json({ courses: all('SELECT id,name FROM courses ORDER BY id'), rooms: all('SELECT * FROM rooms'), simulation: simulation && req.user.role === 'faculty' }));
tutoring.get('/junior/requests', role('junior'), (req, res) => res.json(list(currentQuery + ' WHERE r.juniorId=? ORDER BY r.submitted DESC,r.id DESC', req.user.id)));
tutoring.post('/junior/requests', role('junior'), (req, res) => {
  const { courseId, topic, description, examDate } = req.body;
  requireRule(Number.isInteger(courseId) && one('SELECT id FROM courses WHERE id=?', courseId), 'Choose a valid course.');
  const cleanTopic = field(topic, 'Topic', 120);
  const cleanDescription = field(description, 'Help needed', 4000);
  requireRule(examDate == null || examDate === '' || (typeof examDate === 'string' && validDate(examDate)), 'Enter a valid exam date.');
  const days = (Date.parse(examDate) - Date.parse(kuwaitDate())) / 86400000;
  const priority = days >= 0 && days <= 7 ? 'High' : 'Normal';
  const id = transaction(() => {
    const result = run("INSERT INTO requests VALUES (NULL,?,?,?,?,?,?,'Open',?)", req.user.id, courseId, cleanTopic, cleanDescription, examDate || null, priority, now());
    activity(result.lastInsertRowid, null, 'Tutoring request submitted.');
    notifyEligible({ courseId }, `New tutoring request: ${cleanTopic}.`);
    return result.lastInsertRowid;
  });
  res.status(201).json({ id, priority });
});
function studentRequest(req) {
  const row = authorized(current(req.params.id), req.user);
  return { ...detail(row), canConfirm: canConfirm(row) };
}
tutoring.get('/junior/requests/:id', role('junior'), (req, res) => res.json(studentRequest(req)));
tutoring.post('/junior/requests/:id/cancel', role('junior'), (req, res) => {
  transaction(() => {
    const row = authorized(current(req.params.id), req.user);
    requireRule(row.status === 'Open', 'Only open requests can be cancelled.', 409);
    run("UPDATE requests SET status='Cancelled' WHERE id=?", row.id);
    activity(row.id, null, 'Junior student cancelled the request.');
  });
  res.sendStatus(204);
});
tutoring.get('/senior/requests', role('senior'), (req, res) => res.json({
  rows: list(currentQuery + " WHERE r.status='Open' ORDER BY r.priority='High' DESC,r.submitted,r.id"),
  active: activeCount(req.user.id), limit: activeLimit, enrolled: enrolled(req.user.id),
}));
tutoring.get('/senior/requests/:id', role('senior'), (req, res) => {
  const row = current(req.params.id);
  requireRule(row?.status === 'Open', 'This request is no longer available.', 404);
  const { id, topic, course, priority, junior, examDate, description } = authorized(row, req.user, true);
  res.json({ id, topic, course, priority, junior, examDate, description, eligible: eligible(req.user.id, row.courseId) });
});
tutoring.post('/senior/requests/:id/accept', role('senior'), (req, res) => {
  const { date, time, roomId } = req.body;
  requireRule(typeof date === 'string' && validDate(date) && typeof time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time), 'Choose a valid date and time.');
  const schedule = new Date(date + 'T' + time + ':00+03:00').toISOString();
  requireRule(schedule > now(), 'Choose a future session time.');
  requireRule(Number.isInteger(roomId) && one('SELECT id FROM rooms WHERE id=?', roomId), 'Select a designated library room.');
  const id = transaction(() => {
    const row = current(req.params.id);
    requireRule(row?.status === 'Open', 'This request is no longer available.', 409);
    requireRule(eligible(req.user.id, row.courseId), 'Your enrollment does not qualify for this course.', 403);
    requireRule(activeCount(req.user.id) < activeLimit, 'Your active-task limit has been reached.', 409);
    requireRule(!one(`
      SELECT 1 FROM sessions s JOIN requests r ON r.id=s.requestId WHERE s.cancelled IS NULL
      AND abs(unixepoch(s.scheduled)-unixepoch(?))<3600 AND (s.roomId=? OR s.seniorId=? OR r.juniorId=?)`,
      schedule, roomId, req.user.id, row.juniorId), 'The room or a participant already has a session during this time.', 409);
    const result = run('INSERT INTO sessions VALUES (NULL,?,?,?,?,NULL)', row.id, req.user.id, roomId, schedule);
    run("UPDATE requests SET status='Accepted' WHERE id=?", row.id);
    activity(row.id, result.lastInsertRowid, req.user.name + ' accepted and scheduled the session.');
    notify(row.juniorId, `${req.user.name} accepted your ${row.topic} request.`, '/junior/requests/' + row.id);
    return result.lastInsertRowid;
  });
  res.status(201).json({ id });
});
tutoring.get('/senior/sessions', role('senior'), (req, res) => res.json(list(
  currentQuery.replace('s.cancelled IS NULL','s.seniorId=?') + ' WHERE s.id IS NOT NULL ORDER BY s.scheduled DESC', req.user.id,
)));
tutoring.get('/senior/sessions/:id', role('senior'), (req, res) => {
  const row = checkedSession(req);
  const result = detail(row, false);
  result.status = row.cancelled ? 'Cancelled' : row.status;
  result.history = all('SELECT message,created FROM activity WHERE requestId=? AND (sessionId=? OR sessionId IS NULL) ORDER BY id DESC', row.id, row.sessionId);
  res.json({ ...result, canConfirm: canConfirm(row) });
});
tutoring.post('/senior/sessions/:id/cancel', role('senior'), (req, res) => {
  transaction(() => {
    const row = writableSession(req);
    requireRule(row.status === 'Accepted', 'Only accepted sessions can be cancelled.', 409);
    run('UPDATE sessions SET cancelled=? WHERE id=?', now(), row.sessionId);
    run("UPDATE requests SET status='Open' WHERE id=?", row.id);
    activity(row.id, row.sessionId, 'Senior student cancelled the session. Request reopened.');
    notify(row.juniorId, `Your ${row.topic} session was cancelled. Your request is open again.`, '/junior/requests/' + row.id);
    notifyEligible(row, `Tutoring request reopened: ${row.topic}.`);
  });
  res.sendStatus(204);
});
tutoring.post('/sessions/:id/confirm', (req, res) => {
  transaction(() => {
    requireRule(['junior','senior'].includes(req.user.role), 'Only participants can confirm completion.', 403);
    const row = writableSession(req);
    requireRule(canConfirm(row), 'Completion opens at the scheduled session time.', 409);
    const result = run('INSERT OR IGNORE INTO confirmations VALUES (?,?,?)', row.sessionId, req.user.id, now());
    if (result.changes) activity(row.id, row.sessionId, req.user.name + ' confirmed completion.');
    markReviewReady(row);
  });
  res.sendStatus(204);
});
function canConfirm(row) {
  return row.status === 'Accepted' && (row.scheduled <= now() || (simulation && evidenceCompleteAttendance(row)));
}
function evidenceCompleteAttendance(row) {
  return one('SELECT count(*) total FROM attendance WHERE sessionId=? AND roomId=? AND studentId IN (?,?) AND verified=1', row.sessionId,row.roomId,row.juniorId,row.seniorId).total === 2;
}
tutoring.post('/sessions/:id/notes', role('senior'), (req, res) => {
  transaction(() => {
    const row = writableSession(req);
    run('INSERT INTO notes VALUES (NULL,?,?,?,?)', row.sessionId, req.user.id, field(req.body.body, 'Tutoring note', 4000), now());
    activity(row.id, row.sessionId, 'Tutoring note added.');
  });
  res.sendStatus(204);
});
const upload = multer({ limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 } });
const fileTypes = {
  pdf: ['application/pdf', (data) => data.subarray(0,5).toString() === '%PDF-'],
  png: ['image/png', (data) => data.subarray(0,8).toString('hex') === '89504e470d0a1a0a'],
  jpg: ['image/jpeg', (data) => data.subarray(0,3).toString('hex') === 'ffd8ff'],
  txt: ['text/plain', (data) => { try { return !new TextDecoder('utf-8', { fatal:true }).decode(data).includes('\0'); } catch { return false; } }],
};
tutoring.post('/sessions/:id/documents', (req, res, next) => {
  requireRule(req.user.role !== 'faculty', 'Only participants may upload documents.', 403);
  writableSession(req);
  next();
}, upload.single('file'), (req, res) => {
  const file = req.file;
  requireRule(file?.size, 'Select a non-empty file.');
  const name = field(file.originalname.replace(/[^\p{L}\p{N} ._()-]/gu,'_'), 'Filename', 180);
  const extension = name.split('.').pop().toLowerCase().replace(/^jpeg$/, 'jpg');
  const kind = Object.hasOwn(fileTypes, extension) ? fileTypes[extension] : null;
  requireRule(kind && kind[1](file.buffer), 'Upload a PDF, PNG, JPEG, or UTF-8 text file up to 5 MB.');
  transaction(() => {
    const row = writableSession(req);
    run('INSERT INTO documents VALUES (NULL,?,?,?,?,?)', row.sessionId, req.user.id, name, kind[0], file.buffer);
    activity(row.id, row.sessionId, 'Supporting document uploaded.');
  });
  res.sendStatus(204);
});
tutoring.get('/documents/:id', (req, res) => {
  const doc = one('SELECT * FROM documents WHERE id=?', req.params.id);
  requireRule(doc, 'Document could not be found.', 404);
  authorized(session(doc.sessionId), req.user);
  res.set('X-Frame-Options', 'SAMEORIGIN');
  res.set('Content-Security-Policy', doc.mime === 'application/pdf' ? "default-src 'none'; frame-ancestors 'self'" : "sandbox; default-src 'none'; frame-ancestors 'self'");
  if (req.query.download === '1') res.attachment(doc.name);
  res.type(doc.mime).send(Buffer.from(doc.content));
});
tutoring.get('/faculty/tasks', role('faculty'), (req, res) => res.json(list(currentQuery + " WHERE c.facultyId=? AND r.status IN ('Accepted','Awaiting Review','Completed') ORDER BY COALESCE(v.reviewed,s.scheduled) DESC", req.user.id)));
tutoring.get('/faculty/tasks/:id', role('faculty'), (req, res) => res.json(detail(authorized(current(req.params.id), req.user))));
tutoring.post('/faculty/sessions/:id/simulate', role('faculty'), (req, res) => {
  requireRule(simulation, 'Attendance simulation is disabled.', 403);
  requireRule(['both','junior','senior','missing'].includes(req.body.scenario), 'Select a simulation scenario.');
  transaction(() => simulateAttendance(writableSession(req), req.body.scenario));
  res.sendStatus(204);
});
tutoring.post('/faculty/tasks/:id/review', role('faculty'), (req, res) => {
  const { decision, feedback, quality } = req.body;
  requireRule(['Approved','Rejected'].includes(decision), 'Select a review decision.');
  const comment = field(feedback, decision === 'Rejected' ? 'Rejection reason' : 'Feedback', 4000, decision === 'Rejected');
  transaction(() => {
    const row = authorized(current(req.params.id), req.user);
    requireRule(row.status === 'Awaiting Review', 'This task is not awaiting review.', 409);
    requireRule(evidenceComplete(row), 'Both confirmations and both verified attendance records are required.', 409);
    if (decision === 'Approved') {
      requireRule(eligible(row.seniorId, row.courseId), 'The senior student is not enrolled in a related course.', 409);
      requireRule(quality === true, 'Confirm the tutoring quality meets departmental standards.');
    }
    run('INSERT INTO reviews VALUES (?,?,?,?,?,?)', row.sessionId, req.user.id, decision, comment, quality === true ? 1 : 0, now());
    run("UPDATE requests SET status='Completed' WHERE id=?", row.id);
    activity(row.id, row.sessionId, 'Faculty review recorded. Extra credit: ' + decision + '.');
    notify(row.seniorId, `Extra credit ${decision.toLowerCase()} for ${row.topic}.`, '/senior/sessions/' + row.sessionId);
    notify(row.juniorId, `Faculty review is complete for ${row.topic}.`, '/junior/requests/' + row.id);
  });
  res.sendStatus(204);
});
tutoring.get('/notifications', (req, res) => res.json(all('SELECT * FROM notifications WHERE userId=? ORDER BY id DESC', req.user.id)));
tutoring.post('/notifications/read', (req, res) => {
  requireRule(req.body.id == null || Number.isInteger(req.body.id), 'Invalid notification.');
  run('UPDATE notifications SET read=1 WHERE userId=? AND (? IS NULL OR id=?)', req.user.id, req.body.id ?? null, req.body.id ?? null);
  res.sendStatus(204);
});
