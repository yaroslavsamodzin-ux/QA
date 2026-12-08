-- name: perfect-set
-- what: товар з блоком «Ідеальний комплект» (linksobjectandobject, linkstypes.uniquename = 'perfect_set'): головний і пов'язаний товар видимі, з ціною й залишком, головний — не послуга
-- use: блок «Ідеальний комплект» на ПДП, додавання товару з комплекту в кошик, пре-кошик
-- note: на ПДП блок — div#perfectSet.pdp-perfect-set-main-block (є в HTML, звірено на стейджі 7205150, 7007032). Запит від Ярослава 08.12.2026; «залишок» = будь-який рядок у rests (як в оригіналі), не лише Київ з rest > 0
select p.goodcode code, min(p.goodtitle) title, count(distinct p1.goodcode) linked,
       min(p1.goodcode || ' ' || p1.goodtitle) linked_example
from linksobjectandobject col
join linkstypes lt on col.linktypeid = lt.id
join productcommonrelations p on p.classid = col.catalogobjectclassid and p.goodid = col.catalogobjectid
join productcommonrelations p1 on p1.classid = col.linkedcatalogobjectclassid and p1.goodid = col.linkedcatalogobjectid
join prices p2 on p2.code = p.goodcode
join prices p3 on p3.code = p1.goodcode
where lt.uniquename = 'perfect_set'
  and p.goodvisible is true and p1.goodvisible is true
  and p.goodcode not in (select code from cc_services where code is not null)
  and exists (select 1 from rests where code = p.goodcode)
  and exists (select 1 from rests where code = p1.goodcode)
group by p.goodcode
order by random() limit :limit;
