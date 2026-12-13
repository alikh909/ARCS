import { all, one, run } from '../database/db.mjs';

export const now = () => new Date().toISOString();
export const activeLimit = Number(process.env.ACTIVE_TASK_LIMIT || 2);
if (!Number.isInteger(activeLimit) || activeLimit < 1) throw new Error('ACTIVE_TASK_LIMIT must be a positive integer');
export function requireRule(condition, message, status = 400) {
  if (!condition) throw Object.assign(new Error(message), { status });
}
export function field(value, name, max, required = true) {
  const text = typeof value === 'string' ? value.trim() : '';
  requireRule((text || !required) && text.length <= max, `${name} must ${required ? 'contain 1 to' : 'have at most'} ${max} characters.`);
  return text;
}
export const eligible = (user, course) => !!one(`
  SELECT 1 FROM enrollments e JOIN relationships r ON r.enrolledId=e.courseId
  WHERE e.userId=? AND r.tutoringId=? LIMIT 1`, user, course);
export const enrolled = (id) => all('SELECT c.id,c.name FROM courses c JOIN enrollments e ON e.courseId=c.id WHERE e.userId=? ORDER BY c.name', id);
export const activeCount = (id) => one(`
  SELECT count(*) total FROM sessions s JOIN requests r ON r.id=s.requestId
  WHERE s.seniorId=? AND s.cancelled IS NULL AND r.status='Accepted'`, id).total;
export const activity = (id, session, message) => run('INSERT INTO activity VALUES (NULL,?,?,?,?)', id, session, message, now());
export const notify = (user, message, href) => run('INSERT INTO notifications (userId,message,href,created) VALUES (?,?,?,?)', user, message, href, now());
export function notifyEligible(row, message) {
  for (const student of all("SELECT id FROM users WHERE role='senior'")) {
    if (eligible(student.id, row.courseId)) notify(student.id, message, '/senior/requests');
  }
}
export const requestQuery = `
 SELECT r.*,c.name course,c.facultyId,j.name junior,s.id sessionId,s.seniorId,u.name senior,
 s.scheduled,s.cancelled,l.name room,s.roomId,v.decision,v.feedback,v.reviewed,v.quality,f.name reviewer
 FROM requests r JOIN courses c ON c.id=r.courseId JOIN users j ON j.id=r.juniorId
 LEFT JOIN sessions s ON s.requestId=r.id AND `;
export const requestJoins = `
 LEFT JOIN users u ON u.id=s.seniorId LEFT JOIN rooms l ON l.id=s.roomId
 LEFT JOIN reviews v ON v.sessionId=s.id LEFT JOIN users f ON f.id=v.facultyId`;
export const currentQuery = requestQuery + 's.cancelled IS NULL' + requestJoins;
export function evidence(row) {
  const checks = all('SELECT studentId,confirmed FROM confirmations WHERE sessionId=?', row.sessionId);
  const attendance = all('SELECT * FROM attendance WHERE sessionId=? AND roomId=? AND verified=1', row.sessionId, row.roomId);
  const find = (records, id) => records.find((entry) => entry.studentId === id) || null;
  return {
    juniorConfirmed: find(checks, row.juniorId), seniorConfirmed: find(checks, row.seniorId),
    juniorAttendance: find(attendance, row.juniorId), seniorAttendance: find(attendance, row.seniorId),
  };
}
export const evidenceComplete = (row) => Object.values(evidence(row)).every(Boolean);
export function detail(row, includeHistory = true) {
  return {
    ...row,
    evidence: evidence(row),
    eligible: row.seniorId ? eligible(row.seniorId, row.courseId) : null,
    enrolled: row.seniorId ? enrolled(row.seniorId) : [],
    documents: all('SELECT id,name,mime FROM documents WHERE sessionId=? ORDER BY id', row.sessionId),
    notes: all('SELECT n.body,n.created,u.name FROM notes n JOIN users u ON u.id=n.authorId WHERE sessionId=? ORDER BY n.id DESC', row.sessionId),
    history: includeHistory ? all('SELECT message,created FROM activity WHERE requestId=? ORDER BY id DESC', row.id) : [],
  };
}
export function markReviewReady(row) {
  const proof = evidence(row);
  if (row.status === 'Accepted' && proof.juniorConfirmed && proof.seniorConfirmed) {
    run("UPDATE requests SET status='Awaiting Review' WHERE id=?", row.id);
    activity(row.id, row.sessionId, 'Both students confirmed completion. Task sent to faculty.');
    notify(row.facultyId, `Review ${row.topic}. ${evidenceComplete(row) ? 'Participation evidence is complete.' : 'Library attendance is pending.'}`, '/faculty/tasks/' + row.id);
    notify(row.juniorId, `Your ${row.topic} session is complete.`, '/junior/requests/' + row.id);
    notify(row.seniorId, `Your ${row.topic} session is awaiting faculty review.`, '/senior/sessions/' + row.sessionId);
  }
}
