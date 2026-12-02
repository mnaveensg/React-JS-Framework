import { apiDelete, apiPost, apiPut } from './http';

/** REST helpers for a standard `/resource` + `/resource/:id` endpoint. */
export const createCrudApi = (path) => ({
  create: (input) => apiPost(path, input),
  update: (id, input) => apiPut(`${path}/${id}`, input),
  remove: (id) => apiDelete(`${path}/${id}`),
});
