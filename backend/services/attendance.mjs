import { run } from '../database/db.mjs';
import { activity, evidenceComplete, notify } from './tutoring.mjs';

export function simulateAttendance(row, scenario) {
  const wasComplete = evidenceComplete(row);
  for (const [role, id] of [['junior', row.juniorId], ['senior', row.seniorId]]) {
    run('DELETE FROM attendance WHERE sessionId=? AND studentId=?', row.sessionId, id);
    if (scenario === 'both' || scenario === role) {
      const checkout = new Date(Date.parse(row.scheduled) + 3600000).toISOString();
      run("INSERT INTO attendance VALUES (?,?,?,?,?,1,'Simulated')", row.sessionId, id, row.roomId, row.scheduled, checkout);
    }
  }
  activity(row.id, row.sessionId, 'Simulated library attendance updated.');
  if (row.status === 'Awaiting Review' && !wasComplete && evidenceComplete(row)) {
    notify(row.facultyId, `Attendance evidence for ${row.topic} is complete.`, '/faculty/tasks/' + row.id);
  }
}
