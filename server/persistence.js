/**
 * server/persistence.js
 * Lưu trữ dữ liệu thế giới & hồ sơ người chơi ra file JSON nguyên tử (atomic write)
 * để tránh hỏng dữ liệu khi server khởi động lại đột ngột.
 */
const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, 'data');
const WORLD_FILE = path.join(DATA_DIR, 'world-state.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadWorldState() {
  ensureDataDir();
  try {
    if (!fs.existsSync(WORLD_FILE)) return null;
    const raw = fs.readFileSync(WORLD_FILE, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    console.warn('[persistence] Không đọc được world-state.json, sẽ tạo mới:', err.message);
    return null;
  }
}

function saveWorldState(state) {
  ensureDataDir();
  const tmpFile = WORLD_FILE + '.tmp';
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmpFile, WORLD_FILE);
    return true;
  } catch (err) {
    console.error('[persistence] Lỗi ghi world-state.json:', err.message);
    return false;
  }
}

module.exports = {
  DATA_DIR,
  WORLD_FILE,
  loadWorldState,
  saveWorldState
};
