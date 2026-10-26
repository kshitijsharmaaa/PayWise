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

// Paths and CRUD methods correspond to the verified DRF ModelViewSet routes.
// Department and designation list methods are used only as form lookups. Employee listing is not wired until the name mapping contract is confirmed; mutations remain unconnected.
export const employeeService = createResourceService('employees');
export const departmentService = createResourceService('departments');
export const designationService = createResourceService('designations');