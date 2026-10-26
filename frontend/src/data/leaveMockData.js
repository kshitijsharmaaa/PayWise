// Sample leave requests for the standalone PayWise frontend preview.
const leaveMockData = [
  { id: 'LV-2041', employeeId: 'PW-1003', employeeName: 'Rohan Verma', department: 'Engineering', leaveType: 'Sick leave', startDate: '2026-10-26', endDate: '2026-10-27', days: 2, requestDate: '2026-10-24', status: 'Pending', note: 'Recovering from seasonal flu; medical note provided.' },
  { id: 'LV-2040', employeeId: 'PW-1002', employeeName: 'Sneha Patel', department: 'Product & Design', leaveType: 'Casual leave', startDate: '2026-11-02', endDate: '2026-11-02', days: 1, requestDate: '2026-10-23', status: 'Pending', note: 'Personal appointment.' },
  { id: 'LV-2039', employeeId: 'PW-1006', employeeName: 'Meera Nair', department: 'Operations & Legal', leaveType: 'Annual leave', startDate: '2026-11-09', endDate: '2026-11-11', days: 3, requestDate: '2026-10-22', status: 'Approved', note: 'Family travel.' },
  { id: 'LV-2038', employeeId: 'PW-1004', employeeName: 'Ananya Iyer', department: 'HR & People', leaveType: 'Casual leave', startDate: '2026-10-19', endDate: '2026-10-19', days: 1, requestDate: '2026-10-16', status: 'Approved', note: 'Personal errand.' },
  { id: 'LV-2037', employeeId: 'PW-1007', employeeName: 'Kabir Mehta', department: 'Engineering', leaveType: 'Annual leave', startDate: '2026-10-12', endDate: '2026-10-14', days: 3, requestDate: '2026-10-02', status: 'Rejected', note: 'Overlaps with a planned release; employee was notified.' },
  { id: 'LV-2036', employeeId: 'PW-1001', employeeName: 'Aarav Sharma', department: 'Engineering', leaveType: 'Sick leave', startDate: '2026-09-28', endDate: '2026-09-28', days: 1, requestDate: '2026-09-28', status: 'Approved', note: 'Medical appointment.' },
  { id: 'LV-2035', employeeId: 'PW-1005', employeeName: 'Vikram Joshi', department: 'Sales & Growth', leaveType: 'Casual leave', startDate: '2026-11-06', endDate: '2026-11-06', days: 1, requestDate: '2026-10-25', status: 'Pending', note: 'Personal day.' },
];

export default leaveMockData;