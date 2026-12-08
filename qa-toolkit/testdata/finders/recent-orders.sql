-- name: recent-orders
-- what: останні замовлення в БД (orders.id, не номер з thank-you), з доставкою з customproperties
-- use: знайти своє тестове замовлення після сабміту; номер на thank-you ≠ orders.id
-- note: фільтр за datein/groupid впирається в таймаут 60 с — тому вікно за max(id)
-- url: none
select o.id code, o.datein, o.groupid, left(o.customproperties, 160) customproperties
from orders o
where o.id > (select max(id) - 300 from orders)
order by o.id desc limit :limit;
