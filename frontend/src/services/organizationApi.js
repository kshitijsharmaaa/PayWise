import api from './api';
import { createSalaryComponentService } from './salaryComponentService';
import { createSalaryHistoryService } from './salaryHistoryService';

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

// Paths and CRUD methods correspond to the verified DRF ModelViewSet routes.
export const employeeService = {
  ...createResourceService('employees'),
  me: () => api.get('/employees/me/').then((response) => response.data),
};
export const departmentService = createResourceService('departments');
export const designationService = createResourceService('designations');
export const salaryComponentService = createSalaryComponentService(api);
export const salaryHistoryService = createSalaryHistoryService(api);
export const appraisalService = {
  list: () => api.get('/appraisals/').then((response) => response.data),
  create: (payload) => api.post('/appraisals/', payload).then((response) => response.data),
  update: (id, payload) => api.patch(`/appraisals/${encodeURIComponent(id)}/`, payload).then((response) => response.data),
  decide: (id, payload) => api.post(`/appraisals/${encodeURIComponent(id)}/decision/`, payload).then((response) => response.data),
  currentSalary: (employee, asOf) => api.get('/appraisals/current-salary/', { params: { employee, as_of: asOf } }).then((response) => response.data),
};
