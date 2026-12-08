-- name: together-cheaper
-- what: «Разом дешевше» (пакет 10): головний товар + доданий, акція активна, обидва видимі й у наявності
-- use: блок «Разом дешевше» на ПДП, пре-кошик комплекту, комплект у кошику (рядок з packageid)
select pc.goodcode code, pc.goodtitle title, p.id package, split_part(p.title, '_', 1)::int offer,
       oc.goodcode || ' ' || oc.goodtitle added, o.minorobjectprice added_price
from packages p
join packagesobjects o on o.packageid = p.id
join specialoffers s on s.id = split_part(p.title, '_', 1)::int
join productcommonrelations pc on pc.classid = p.mainobjectclassid and pc.goodid = p.mainobjectid and pc.goodvisible
join productcommonrelations oc on oc.classid = o.minorobjectclassid and oc.goodid = o.minorobjectid and oc.goodvisible
where p.packagetypeid = 10 and s.visible
  and (s.datefrom is null or s.datefrom <= now()) and (s.dateto is null or s.dateto > now())
  and exists (select 1 from rests r where r.code = pc.goodcode and r.cityid = 11 and r.rest > 0)
  and exists (select 1 from rests r where r.code = oc.goodcode and r.cityid = 11 and r.rest > 0)
order by random() limit :limit;
