import { buildYds } from './build-yds.mjs';
import { buildCatalog } from './build-catalog.mjs';
import { buildPwa } from './build-pwa.mjs';
import { buildMobile } from './build-mobile.mjs';
import { buildB1Day09 } from './build-b1-day09.mjs';
import { buildA2Exam } from './build-a2-exam.mjs';
import { buildA1Exam } from './build-a1-exam.mjs';
import { buildB1Exam } from './build-b1-exam.mjs';
try {
  if(process.env.CI==='true'){
    const {readFile}=await import('node:fs/promises');
    const config=await readFile(new URL('../assets/access-config.js',import.meta.url),'utf8');
    if(!/apiBase\s*:\s*['"]https:\/\//.test(config))throw new Error('Canlı giriş servisi bağlanmadan yayın yapılmaz. assets/access-config.js apiBase alanını tamamlayın.');
  }
  await buildYds();
  await buildB1Day09();
  await buildA2Exam();
  await buildA1Exam();
  await buildB1Exam();
  await buildCatalog({output:'_site'});
  await buildPwa();
  await buildMobile();
} catch(error) {
  console.error(`Site oluşturulamadı: ${error.message}`);
  process.exitCode=1;
}
