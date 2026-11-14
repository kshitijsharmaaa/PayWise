const periodsPath = '/payroll/periods/';
const recordsPath = '/payroll/records/';
const adjustmentsPath = '/payroll/adjustments/';

export function createPayrollService(client) {
  const itemPath = (base, id) => `${base}${encodeURIComponent(id)}/`;
  const unwrap = (request) => request.then(({ data }) => data);
  return {
    listPeriods: () => unwrap(client.get(periodsPath)),
    createPeriod: (payload) => unwrap(client.post(periodsPath, payload)),
    listRecords: () => unwrap(client.get(recordsPath)),
    createRecord: (payload) => unwrap(client.post(recordsPath, payload)),
    updateRecord: (id, payload) => unwrap(client.patch(itemPath(recordsPath, id), payload)),
    deleteRecord: (id) => unwrap(client.delete(itemPath(recordsPath, id))),
    process: (id) => unwrap(client.post(`${itemPath(recordsPath, id)}process/`)),
    approve: (id) => unwrap(client.post(`${itemPath(recordsPath, id)}approve/`)),
    markPaid: (id) => unwrap(client.post(`${itemPath(recordsPath, id)}mark-paid/`)),
    listAdjustments: () => unwrap(client.get(adjustmentsPath)),
    createAdjustment: (payload) => unwrap(client.post(adjustmentsPath, payload)),
    updateAdjustment: (id, payload) => unwrap(client.patch(itemPath(adjustmentsPath, id), payload)),
    deleteAdjustment: (id) => unwrap(client.delete(itemPath(adjustmentsPath, id))),
  };
}
