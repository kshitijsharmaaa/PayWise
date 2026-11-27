import api from './api';

function createResourceService(resourcePath) {
  const collectionPath = `/${resourcePath}/`;
  const itemPath = (id) => `${collectionPath}${encodeURIComponent(id)}/`;
  const unwrap = (request) => request.then((response) => response.data);

  return {
    list: () => unwrap(api.get(collectionPath)),
    retrieve: (id) => unwrap(api.get(itemPath(id))),
    create: (payload) => unwrap(api.post(collectionPath, payload)),
    update: (id, payload) => unwrap(api.put(itemPath(id), payload)),
    partialUpdate: (id, payload) => unwrap(api.patch(itemPath(id), payload)),
    remove: (id) => unwrap(api.delete(itemPath(id))),
  };
}

// Paths correspond to existing DRF routes. Employee creation provisions the
// linked Django user and employee profile atomically on the backend.
export const employeeService = createResourceService('employees');
export const departmentService = createResourceService('departments');
export const designationService = createResourceService('designations');
export const currentAccountService = {
  retrieve: () => api.get('/auth/me/').then((response) => response.data),
};
export const attendanceService = createResourceService('attendance');
export const leaveRequestService = {
  ...createResourceService('leave-requests'),
  approve: (id) => api.post(`/leave-requests/${encodeURIComponent(id)}/approve/`).then((response) => response.data),
  reject: (id) => api.post(`/leave-requests/${encodeURIComponent(id)}/reject/`).then((response) => response.data),
};
export const salaryComponentService = createResourceService('salary-components');
export const salaryAssignmentService = createResourceService('salary-components/assignments');
export const payrollPeriodService = createResourceService('payroll/periods');
export const payrollRecordService = createResourceService('payroll/records');
