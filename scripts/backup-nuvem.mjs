// Baixa uma cópia completa do banco da nuvem para backups/nuvem (pasta fora do git).
import { mkdirSync } from 'node:fs';
import { execSync } from 'node:child_process';
mkdirSync('backups/nuvem', { recursive: true });
const file = `backups/nuvem/mei-${new Date().toISOString().replace(/[:.]/g, '-')}.sql`;
execSync(`npx wrangler d1 export gerenciamento-mei-db --remote --output "${file}"`, { stdio: 'inherit' });
console.log(`Backup salvo em ${file}. Contém dados financeiros: guarde em local protegido.`);
