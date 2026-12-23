import { metaFor } from '@/lib/titles';
import { getSql } from '@/server/core/db';
import { lang as getLang } from '@/server/http/context';
import { pickableNotes } from '@/server/scent/service';
import { showTestFixtures } from '@/server/catalog/service';
import { TwinClient } from '@/components/TwinClient';

export async function generateMetadata() { return metaFor('twin', { description: 'اكتب اسم عطر عالمي كيعجبك ولقا العطور الخليجية اللي نوتاتها قريبة منو.', alternates: { canonical: '/twin' } }); }
export default async function TwinPage() {
  const sql = getSql();
  const lang = await getLang();
  const [notes, ex] = await Promise.all([pickableNotes(sql), sql`SELECT r.id, r.name, r.house, r.is_test_fixture FROM scent_references r
    LEFT JOIN (SELECT reference_id, sum(hits) AS h FROM scent_twin_searches GROUP BY reference_id) s ON s.reference_id = r.id
    WHERE r.active AND (NOT r.is_test_fixture OR ${showTestFixtures()}) ORDER BY s.h DESC NULLS LAST, r.id LIMIT 5`]);
  const ar = lang === 'ar';
  return (
    <div className="container page stack twin-page">
      <header className="twin-hero">
        <span className="eyebrow">{ar ? 'جديد' : (lang === 'en' ? 'New' : 'Nouveau')}</span>
        <h1>{ar ? 'التوأم العطري' : (lang === 'en' ? 'Scent twin' : 'Jumeau olfactif')}</h1>
        <p className="muted">{ar ? 'كتب اسم عطر عالمي كيعجبك، ونقترحو عليك عطور خليجية أصلية نوتاتها قريبة منو. المقارنة مبنية غير على النوتات اللي معلنة رسميًا.' : (lang === 'en' ? 'Type a perfume you love: we suggest Gulf perfumes with similar notes, based on officially declared notes.' : 'Tapez un parfum que vous aimez : nous proposons des parfums du Golfe aux notes proches, d’après les notes officiellement déclarées.')}</p>
      </header>
      <TwinClient lang={lang} notes={notes} examples={ex.map((r) => ({ id: Number(r.id), name: r.name, house: r.house, demo: !!r.is_test_fixture }))} />
    </div>
  );
}
