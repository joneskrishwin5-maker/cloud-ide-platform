const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL?.trim() || 'http://localhost:5000'
).replace(/\/+$/, '');
const API_BASE_URL = `${BACKEND_URL}/api/rooms`;

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(
      data.message || data.error || `Request failed (${response.status})`
    );
  }

  return data;
}

export function createRoom(payload = {}) {
  return request(API_BASE_URL, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function listRooms() {
  return request(API_BASE_URL, {
    method: 'GET',
  });
}

export function getRoom(roomId) {
  return request(`${API_BASE_URL}/${encodeURIComponent(roomId)}`, {
    method: 'GET',
  });
}

export function saveRoomFiles(roomId, payload) {
  return request(`${API_BASE_URL}/${encodeURIComponent(roomId)}/files`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function addRoomFile(roomId, payload) {
  return request(`${API_BASE_URL}/${encodeURIComponent(roomId)}/files`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteRoomFile(roomId, fileName) {
  return request(
    `${API_BASE_URL}/${encodeURIComponent(roomId)}/files/${encodeURIComponent(fileName)}`,
    {
      method: 'DELETE',
    }
  );
}

// Week 3 Replay API helpers
export function getRoomHistory(roomId) {
  return request(`${API_BASE_URL}/${encodeURIComponent(roomId)}/history`, {
    method: 'GET',
  });
}

export function getRoomSnapshot(roomId, snapshotId) {
  return request(
    `${API_BASE_URL}/${encodeURIComponent(roomId)}/history/${encodeURIComponent(snapshotId)}`,
    {
      method: 'GET',
    }
  );
}

export function restoreRoomSnapshot(roomId, snapshotId) {
  return request(
    `${API_BASE_URL}/${encodeURIComponent(roomId)}/history/${encodeURIComponent(snapshotId)}/restore`,
    {
      method: 'POST',
    }
  );
}