-- name: action-single-category
-- what: активна акція, у extradata рівно одна категорія («60;») — сайт веде її на лістинг 2-го рівня
-- use: акція + категорія, плашка категорії, дублі на 2-му рівні; URL — /uk/actions/<offer>
-- url: actions
select s.id code, s_.title title, s.extradata, s.dateto
from specialoffers s
left join specialoffers_ s_ on s_.id = s.id and s_.languageid = 1
where s.visible and (s.datefrom is null or s.datefrom <= now()) and (s.dateto is null or s.dateto > now())
  and s.extradata ~ '^\s*\d+;\s*$'
order by random() limit :limit;
