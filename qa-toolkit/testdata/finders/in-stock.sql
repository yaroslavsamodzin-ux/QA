-- name: in-stock
-- what: звичайний видимий товар у наявності в Києві, без подарунків і «Разом дешевше», не передзамовлення
-- use: «просто товар» для кошика, чекауту, ліміту кошика; :class — фільтр за classes.uniquename (порожньо = будь-який)
select pc.goodcode code, pc.goodtitle title, c.uniquename class, r.rest
from productcommonrelations pc
join classes c on c.classid = pc.classid
join rests r on r.code = pc.goodcode and r.cityid = 11 and r.rest > 0
where pc.goodvisible and not coalesce(pc.ispreorder, false)
  and (:'class' = '' or c.uniquename = :'class')
  and not exists (select 1 from packages p where p.mainobjectclassid = pc.classid and p.mainobjectid = pc.goodid and p.packagetypeid in (7, 10))
order by random() limit :limit;
