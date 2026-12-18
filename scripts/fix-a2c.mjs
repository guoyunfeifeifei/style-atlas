import fs from 'node:fs';
import path from 'node:path';
const p = path.resolve(process.argv[2] ?? '.', 'data/raw/A2c.part1.json');
const a = JSON.parse(fs.readFileSync(p, 'utf8'));
const map = {
  a2c_indonesian_batik: ['craft','technique'],
  a2c_wayang_kulit: ['image','tradition'],
  a2c_thai_ramakien_mural: ['image','tradition'],
  a2c_burmese_lacquerware: ['craft','technique'],
  a2c_khmer_bas_relief: ['image','tradition'],
  a2c_vietnamese_silk_painting: ['image','tradition'],
  a2c_hmong_story_cloth: ['craft','tradition'],
  a2c_malay_songket: ['craft','technique'],
  a2c_sumba_ikat: ['craft','technique'],
  a2c_toraja_tau_tau: ['image','tradition'],
  a2c_ifugao_bulul: ['image','tradition'],
  a2c_filipino_jeepney_art: ['aesthetic','aesthetic'],
  a2c_thai_bencharong: ['craft','technique'],
  a2c_lao_silk_weaving: ['craft','technique'],
  a2c_vietnamese_propaganda_poster: ['design','format'],
  a2c_burmese_nat_painting: ['image','tradition'],
  a2c_khmer_sbek_thom: ['image','tradition'],
  a2c_peranakan_tilework: ['design','style'],
  a2c_kazakh_shyrdak: ['craft','technique'],
  a2c_turkmen_carpet: ['craft','technique'],
  a2c_kyrgyz_ala_kiyiz: ['craft','technique'],
  a2c_mongolian_thangka: ['image','tradition'],
  a2c_tajik_chakan: ['craft','technique'],
  a2c_jain_miniature: ['image','tradition'],
  a2c_basholi_painting: ['image','school']
};
for (const e of a) {
  const m = map[e.id];
  if (!m) continue;
  e.domain = m[0];
  e.kind = m[1];
}
fs.writeFileSync(p, JSON.stringify(a, null, 1), 'utf8');
console.log(a.length, [...new Set(a.map(x => x.domain))].join(','), [...new Set(a.map(x => x.kind))].join(','));