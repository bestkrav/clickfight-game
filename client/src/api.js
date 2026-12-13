import { io } from 'socket.io-client';

export const socket = io('/', {
  autoConnect: true,
  transports: ['websocket', 'polling'],
});

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getHealth: () => request('/api/health'),
  exportBackup: () => request('/api/backup'),
  importBackup: (payload) =>
    request('/api/backup/import', { method: 'POST', body: JSON.stringify(payload) }),
  importBackupZip: async (file, onProgress) => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('backup', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/backup/import-zip');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || 'ZIP restore failed'));
          }
        } catch {
          reject(new Error('Invalid ZIP restore response'));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during ZIP restore'));
      xhr.send(formData);
    });
  },

  getStories: () => request('/api/stories'),
  getStory: (id) => request(`/api/stories/${id}`),
  createStory: (story) => request('/api/stories', { method: 'POST', body: JSON.stringify(story) }),
  updateStory: (id, story) =>
    request(`/api/stories/${id}`, { method: 'PUT', body: JSON.stringify(story) }),
  deleteStory: (id) => request(`/api/stories/${id}`, { method: 'DELETE' }),

  getSettings: () => request('/api/settings'),
  updateSettings: (settings) =>
    request('/api/settings', { method: 'PUT', body: JSON.stringify(settings) }),

  getSession: () => request('/api/session'),
  resetSession: () => request('/api/session/reset', { method: 'POST' }),
  resetTeamVotes: (team) =>
    request('/api/session/reset-team-votes', {
      method: 'POST',
      body: JSON.stringify({ team }),
    }),

  ivrJoin: (callerId) =>
    request('/api/ivr/join', {
      method: 'POST',
      body: JSON.stringify(callerId ? { callerId } : {}),
    }),
  ivrVote: (callerId, choice) =>
    request('/api/ivr/vote', {
      method: 'POST',
      body: JSON.stringify({ callerId, choice }),
    }),
  simulatorVote: (team, choice, count = 1) =>
    request('/api/simulator/vote', {
      method: 'POST',
      body: JSON.stringify({ team, choice, count }),
    }),

  // Generic media upload (audio / images / video) — the server accepts any file under the 'video' field
  uploadMedia: (file, onProgress) => api.uploadVideo(file, onProgress),

  uploadVideo: async (file, onProgress) => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('video', file);
      const xhr = new XMLHttpRequest();
      xhr.open('POST', '/api/upload');
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && onProgress) {
          onProgress(Math.round((e.loaded / e.total) * 100));
        }
      };
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300) {
            resolve(data);
          } else {
            reject(new Error(data.error || 'Upload failed'));
          }
        } catch {
          reject(new Error('Invalid upload response'));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload'));
      xhr.send(formData);
    });
  },
};
