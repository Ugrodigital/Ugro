import fs from 'node:fs';

const file = 'public/data/health-index.json';
const current = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
current.updated_at = new Date().toISOString();
fs.writeFileSync(file, JSON.stringify(current, null, 2));
console.log('Updated health-index.json at', current.updated_at);
