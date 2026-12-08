// Виконується через javascript_tool на сторінці Jenkins у Work Chrome:
//   https://deploy.foxtrot.ua/job/dev/job/deploy-dyn-env-paralell/
// Перед виконанням: __STAND__ → ім'я стенда (samodzin), __REPOS__ → репо з MR задачі
// (['foxtrot-site','foxtrot-api-main']); на початок додати «await ». Готову команду друкує
//   node qa-toolkit/stand-check/snippet.js samodzin foxtrot-site foxtrot-api-main
// Вивід javascript_tool обрізається ~1500 символів, тому лише: остання збірка, та, що на стенді
// (остання SUCCESS), номери впалих між ними й помилки найсвіжішої впалої. URL з «?» не повертати.
// Job тримає лише ~20 останніх збірок (усіх стендів): успішної збірки стенда в історії може вже не бути —
// тоді deployed відсутній, а oldestKept каже, до якого номера історія є.
(async () => {
  const STAND = '__STAND__';
  const REPOS = __REPOS__;
  const base = '/job/dev/job/deploy-dyn-env-paralell/';
  const list = await fetch(base + 'api/json?tree=builds[number,displayName,result,building,timestamp,duration]{0,500}').then(r => r.json());
  const mine = list.builds.filter(b => b.displayName.endsWith('deployed-' + STAND));
  const latest = mine[0];
  const okIdx = mine.findIndex(b => b.result === 'SUCCESS');
  const lastOk = mine[okIdx];
  const failed = mine.slice(0, okIdx < 0 ? 5 : okIdx).filter(b => b.result === 'FAILURE');
  const repoOf = a => (a.remoteUrls || [''])[0].split('/').pop().replace(/\.git$/, '');
  async function info(b) {
    const d = await fetch(base + b.number + '/api/json?tree=actions[parameters[name,value],lastBuiltRevision[SHA1],remoteUrls]').then(r => r.json());
    const branches = {}, notDeployed = [];
    for (const p of d.actions.filter(a => a.parameters).flatMap(a => a.parameters)) {
      if (p.name.startsWith('DEPLOY_')) { if (p.value === false) notDeployed.push(p.name.slice(7)); }
      else if (/^(SITE|API\w*|MACARON|SELLER)$/.test(p.name) && p.value !== 'master') branches[p.name] = p.value;
    }
    const revs = {};
    for (const a of d.actions.filter(a => a.lastBuiltRevision)) if (REPOS.includes(repoOf(a))) revs[repoOf(a)] = a.lastBuiltRevision.SHA1.slice(0, 10);
    return { n: b.number, result: b.building ? 'BUILDING' : b.result, start: new Date(b.timestamp).toISOString().slice(0, 16) + 'Z',
      min: Math.round(b.duration / 60000), branches, notDeployed, revs };
  }
  const clean = l => l.replace(/^.*\/(\w+\.\w+\(\d+)[,\d]*\)/, '$1)').replace(/\s*\[\/.*$/, '').replace(/\?[^\s"]*/g, '?…').slice(0, 110);
  let errors = [];
  if (failed.length) {
    const lines = (await fetch(base + failed[0].number + '/consoleText').then(r => r.text())).split('\n');
    errors = [...new Set(lines.filter(l => /: error [A-Z]+\d+|UPGRADE FAILED|ImagePull|CrashLoop|timed out/.test(l)).map(clean))].slice(0, 2);
    if (!errors.length) errors = lines.filter(Boolean).slice(-3).map(clean);
  }
  return JSON.stringify({ stand: STAND, latest: latest && await info(latest),
    deployed: lastOk && lastOk !== latest ? await info(lastOk) : undefined,
    failed: failed.map(b => b.number), errors, oldestKept: list.builds.slice(-1)[0]?.number });
})()
