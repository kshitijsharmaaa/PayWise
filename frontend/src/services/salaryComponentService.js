const path = '/salary-components/';

export function createSalaryComponentService(client) {
  return {
    list: () => client.get(path).then(({ data }) => data),
    create: (payload) => client.post(path, payload).then(({ data }) => data),
    update: (id, payload) => client.patch(`${path}${encodeURIComponent(id)}/`, payload).then(({ data }) => data),
    activate: (id) => client.patch(`${path}${encodeURIComponent(id)}/`, { is_active: true }).then(({ data }) => data),
    deactivate: (id) => client.post(`${path}${encodeURIComponent(id)}/deactivate/`).then(({ data }) => data),
  };
}
