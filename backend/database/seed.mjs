import { one, run, transaction } from './db.mjs';
import { hashPassword } from '../services/password.mjs';

export function seed() {
  transaction(() => {
    if (one('SELECT id FROM users LIMIT 1')) return;
    for (const role of ['junior', 'senior', 'faculty']) run('INSERT INTO roles VALUES (?)', role);
    const groups = [
      ['junior', ['Mariam Al-Sabah','Abdullah Al-Rashid','Dana Al-Mutairi','Omar Al-Ajmi','Hessa Al-Dosari','Ahmed Al-Shammari','Noura Al-Enzi','Fahad Al-Hajri','Lulwa Al-Qattan','Khaled Al-Kandari']],
      ['senior', ['Yousef Al-Hamad','Sara Al-Otaibi','Khalid Al-Salem','Fatima Al-Awadhi','Ali Al-Bader','Reem Al-Sayegh','Bader Al-Roumi','Noor Al-Farsi']],
      ['faculty', ['Dr. Amal Al-Najjar','Dr. Hassan Al-Sharif','Dr. Latifa Al-Mansour']],
    ];
    for (const [role, names] of groups) names.forEach((name, index) => {
      run('INSERT INTO users VALUES (NULL,?,?,?,?,?)', name, role + (index ? index + 1 : '') + '@ku.example', 'KU-' + role[0].toUpperCase() + (1001 + index), role, hashPassword('ArcsDemo2026!'));
    });
    const courses = ['Programming 1','Data Structures','Database Systems','Software Engineering','Computer Networks','Operating Systems','Web Development','Discrete Mathematics'];
    courses.forEach((name, i) => {
      const id = i + 1;
      run('INSERT INTO courses VALUES (?,?,?)', id, name, i < 4 ? 19 : i < 6 ? 20 : 21);
      run('INSERT INTO relationships VALUES (?,?)', id, id);
    });
    for (const [source, target] of [[4,1],[4,2],[7,3],[6,2],[2,1]]) run('INSERT INTO relationships VALUES (?,?)', source, target);
    for (const [senior, course] of [[11,4],[11,3],[12,3],[13,4],[14,5],[15,6],[16,7],[17,8],[18,2]]) run('INSERT INTO enrollments VALUES (?,?)', senior, course);
    for (const room of ['Library Room A101','Library Room A102','Library Room B201','Library Room B202']) run('INSERT INTO rooms VALUES (NULL,?)', room);
    const topics = [
      'Recursion Fundamentals','Binary Search Trees','SQL Joins','Project Structure','Loop Debugging','IP Subnetting','Process Scheduling','Accessible Forms',
      'Proof by Induction','Array Indexing','Heap Operations','Database Normalization','Use Case Modeling','Network Layers','Memory Paging','Responsive Layouts',
      'Graph Traversal','Function Parameters','Hash Collisions','SQL Aggregation','Design Patterns','Routing Tables','Thread Synchronization','Form Validation',
      'Set Operations','Nested Loops','Tree Traversal','Foreign Keys','Unit Test Design','TCP Handshake',
    ];
    const descriptions = [
      'I can trace simple examples but get stuck when the input changes. I would like to work through a new example together.',
      'I have reviewed the lecture slides and attempted the worksheet. Could we compare approaches to the practice problems?',
      'My solution works for the first example but fails on a few edge cases. I would like help diagnosing the issue.',
    ];
    const topicCourses = [1,2,3,4,1,5,6,7,8,1,2,3,4,5,6,7,2,1,2,3,4,5,6,7,8,1,2,3,4,5];
    topics.forEach((topic, i) => {
      const id = i + 1;
      const juniorId = i < 3 ? 1 : 2 + i % 9;
      const courseId = topicCourses[i];
      const status = ({2:'Accepted',10:'Awaiting Review',11:'Awaiting Review',12:'Completed',13:'Completed',14:'Cancelled',21:'Accepted',27:'Awaiting Review'})[id] || 'Open';
      const date = new Date(Date.UTC(2026,9,27 - i,8)).toISOString();
      const urgent = [1,7,22].includes(id);
      const exam = urgent ? new Date(Date.parse(date) + 3 * 86400000).toISOString().slice(0,10) : null;
      run('INSERT INTO requests VALUES (?,?,?,?,?,?,?,?,?)', id, juniorId, courseId, topic, descriptions[i % 3], exam, urgent ? 'High' : 'Normal', status, date);
      run('INSERT INTO activity VALUES (NULL,?,NULL,?,?)', id, 'Tutoring request submitted.', date);
      if (status === 'Open' || status === 'Cancelled') {
        if (id === 14) run('INSERT INTO activity VALUES (NULL,?,NULL,?,?)', id, 'Junior student cancelled the request.', date);
        if (id === 5) {
          run('INSERT INTO sessions VALUES (105,?,11,3,?,?)', id, date, date);
          run('INSERT INTO activity VALUES (NULL,?,105,?,?)', id, 'Senior student cancelled the session. Request reopened.', date);
        }
        return;
      }
      const seniorId = ({2:11,10:11,11:18,12:12,13:13,21:13,27:17})[id];
      const scheduled = new Date(Date.UTC(2026,10,id,10)).toISOString();
      run('INSERT INTO sessions VALUES (?,?,?,?,?,NULL)', id, id, seniorId, 1, scheduled);
      run('INSERT INTO activity VALUES (NULL,?,?,?,?)', id, id, 'Session accepted and scheduled.', date);
      if (status === 'Accepted') return;
      for (const student of [juniorId, seniorId]) {
        run('INSERT INTO confirmations VALUES (?,?,?)', id, student, scheduled);
        if (id !== 11 || student === juniorId) run("INSERT INTO attendance VALUES (?,?,1,?,NULL,1,'Simulated')", id, student, scheduled);
      }
      run('INSERT INTO notes VALUES (NULL,?,?,?,?)', id, seniorId, 'We reviewed the exercise, traced a second example, and discussed how to check the result independently.', scheduled);
      run('INSERT INTO activity VALUES (NULL,?,?,?,?)', id, id, 'Both students confirmed completion. Task sent to faculty.', scheduled);
      if (status === 'Completed') {
        run('INSERT INTO reviews VALUES (?,?,?,?,?,?)', id, 19, id === 12 ? 'Approved' : 'Rejected', id === 12 ? 'Clear explanation and well-documented practice.' : 'The submitted work needs more detail about the tutoring approach.', id === 12 ? 1 : 0, scheduled);
      }
    });
    run('INSERT INTO documents VALUES (NULL,10,11,?,?,?)', 'Tutoring worksheet.txt', 'text/plain', Buffer.from('Programming 1 tutoring worksheet\n\nWe traced a loop that counts matching elements in an array. The junior student then explained how the starting index, stopping condition, and increment affect the result.'));
    run('INSERT INTO notifications (userId,message,href,created) VALUES (1,?,?,?)', 'Yousef Al-Hamad accepted your Binary Search Trees request.', '/junior/requests/2', '2026-10-27T08:00:00.000Z');
    run('INSERT INTO notifications (userId,message,href,created) VALUES (19,?,?,?)', 'A tutoring task is ready for faculty review.', '/faculty/tasks/10', '2026-11-10T10:00:00.000Z');
  });
}

if (process.argv.includes('--seed')) seed();
