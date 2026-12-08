-- name: gift-one
-- what: товар з одним подарунком за покупку (пакет 7), акція активна, товар і подарунок видимі, товар у наявності
-- use: «Подарунок за покупку», пре-кошик з подарунком, ліміт кошика (подарунок не займає рядок)
with g as (
  select p.id package, p.mainobjectclassid c, p.mainobjectid i, s.id offer, o.minorobjectclassid mc, o.minorobjectid mi
  from packages p
  join packagesobjects o on o.packageid = p.id
  join specialoffers s on s.id = split_part(p.title, '_', 1)::int
  where p.packagetypeid = 7 and s.visible
    and (s.datefrom is null or s.datefrom <= now()) and (s.dateto is null or s.dateto > now()))
select pc.goodcode code, pc.goodtitle title, min(g.offer) offer, count(distinct g.package) variants,
       min(oc.goodcode || ' ' || oc.goodtitle) gift
from g
join productcommonrelations pc on pc.classid = g.c and pc.goodid = g.i and pc.goodvisible
join productcommonrelations oc on oc.classid = g.mc and oc.goodid = g.mi
where exists (select 1 from rests r where r.code = pc.goodcode and r.cityid = 11 and r.rest > 0)
group by 1, 2
having count(distinct g.offer) = 1
order by random() limit :limit;
