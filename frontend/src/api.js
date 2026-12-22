const BASE = '/api';

async function request(path, options = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
  } catch {
    throw new Error('Cannot reach C++ backend server on port 8080. Ensure backend\\bin\\server.exe is running.');
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('text/csv')) {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  }
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      if (!res.ok) {
        throw new Error(
          res.status >= 500
            ? 'C++ backend server is unavailable (port 8080). Start backend\\bin\\server.exe.'
            : `HTTP ${res.status}: ${text.slice(0, 120)}`
        );
      }
      throw new Error('Invalid JSON response from C++ backend server.');
    }
  }
  if (!res.ok) {
    throw new Error((data && data.error) || `HTTP ${res.status}`);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  dashboard: () => request('/dashboard'),
  departments: () => request('/departments'),

  // Employees
  listEmployees: (params = {}) => {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    });
    return request(`/employees?${qs.toString()}`);
  },
  searchEmployee: (id) => request(`/employees/search?id=${encodeURIComponent(id)}`),
  addEmployee: (emp) => request('/employees', { method: 'POST', body: JSON.stringify(emp) }),
  updateEmployee: (id, emp) => request(`/employees/${id}`, { method: 'PUT', body: JSON.stringify(emp) }),
  deleteEmployee: (id) => request(`/employees/${id}`, { method: 'DELETE' }),
  importCsv: (csv, replace = false) =>
    request('/employees/import', { method: 'POST', body: JSON.stringify({ csv, replace }) }),
  exportCsv: () => request('/employees/export'),
  generateEmployees: (count, order = 'random', seed = 42) =>
    request('/employees/generate', { method: 'POST', body: JSON.stringify({ count, order, seed }) }),

  // Visualizers (real C++ AVL & RB sandbox trees)
  getVizTree: (type) => request(`/visualizer/${type}`),
  vizInsert: (type, payload) =>
    request(`/visualizer/${type}/insert`, { method: 'POST', body: JSON.stringify(payload) }),
  vizSearch: (type, id) =>
    request(`/visualizer/${type}/search`, { method: 'POST', body: JSON.stringify({ id: Number(id) }) }),
  vizDelete: (type, id) =>
    request(`/visualizer/${type}/delete`, { method: 'POST', body: JSON.stringify({ id: Number(id) }) }),
  vizPreset: (type, preset) =>
    request(`/visualizer/${type}/preset`, { method: 'POST', body: JSON.stringify({ preset }) }),

  // Hash Table
  hashTable: () => request('/hashtable'),

  // Batch Queue
  getBatch: () => request('/batch'),
  enqueueBatch: (operations) =>
    request('/batch/enqueue', { method: 'POST', body: JSON.stringify({ operations }) }),
  processBatch: () => request('/batch/process', { method: 'POST' }),
  clearBatch: () => request('/batch', { method: 'DELETE' }),

  // History Linked List
  getHistory: (employeeId = 0, limit = 250) =>
    request(`/history?employeeId=${employeeId}&limit=${limit}`),
  clearHistory: () => request('/history', { method: 'DELETE' }),

  // Validation
  runValidation: () => request('/validate', { method: 'POST' }),
  setAutoValidate: (enabled) =>
    request('/validate/auto', { method: 'POST', body: JSON.stringify({ enabled }) }),

  // Benchmarks
  latestBenchmark: () => request('/benchmark/latest'),
  runBenchmark: (sizes, iterations = 2, seed = 42, order = 'random') =>
    request('/benchmark/run', { method: 'POST', body: JSON.stringify({ sizes, iterations, seed, order }) }),
};

