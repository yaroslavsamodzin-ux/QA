-- name: with-services
-- what: товар у наявності з послугами (product_services), доступними в Києві (services_availability city 38044); послуги згруповано
-- use: «Захист техніки» / «Встановлення техніки» на ПДП і в пре-кошику, «Додай все необхідне» в кошику, послуга як рядок у кошику
-- note: групи — cc_services_group (1 ТБ, 2 налаштування, 3 захист, 4 встановлення, 6 вивезення). Послуга без рядка Києва в services_availability на ПДП не показується
--       (звірено 08.12 на стейджі, NOKIA 6906571: 15 з 16 послуг БД = 15 на сторінці, відсутня саме 6967989 без Києва). pricefrom/priceto — діапазон ціни товару
--       для цього коду захисту: збігається на 3 товарах (5866841, 5866842, 6906571 за 1149 ₴ → 1001–2001), як правило коду не перевірено
with s as (
  select ps.code, ps.groupid, g_.title grp, ps.servicecode, sc.goodtitle stitle
  from product_services ps
  join productcommonrelations sc on sc.goodcode = ps.servicecode and sc.goodvisible
  left join cc_services_group_ g_ on g_.id = ps.groupid and g_.languageid = 1
  where exists (select 1 from services_availability a where a.code = ps.servicecode and a.city = 38044))
select pc.goodcode code, pc.goodtitle title, count(distinct s.groupid) groups,
       string_agg(distinct coalesce(s.grp, 'група ' || s.groupid) || ': ' || s.servicecode || ' ' || s.stitle, ' | ') services
from productcommonrelations pc
join s on s.code = pc.goodcode
where pc.goodvisible
  and exists (select 1 from rests r where r.code = pc.goodcode and r.cityid = 11 and r.rest > 0)
group by 1, 2
order by random() limit :limit;
