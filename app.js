// ---------------------- Modelo de Estado ----------------------
    const $ = (sel) => document.querySelector(sel);
    const el = (tag, cls, html) => { const x = document.createElement(tag); if (cls) x.className = cls; if (html!=null) x.innerHTML = html; return x; };

    const state = {
      mode: 'ordered',        // 'full' | 'ordered'
      crashed: false,
      // disco simplificado
      dir: {},                // { name: inodeId }
      inodes: {},             // { inodeId: {name,size,blocks:[], ver} }
      blocks: {},             // { id: data }
      // journal linear
      journal: [],            // entries
      fsynced: false          // marca didática para ORDERED
    };

    // Entry do journal: {id, tx, kind, payload, state}
    // kind: BEGIN_TX | ALLOC_BLOCK | WRITE_DATA | UPDATE_DIR | UPDATE_INODE | COMMIT
    // state: PENDING | COMMITTED | APPLIED | DROPPED

    const timeline = [];

    const KIND_LABEL = {
      BEGIN_TX: 'Início da Transação (TX)',
      ALLOC_BLOCK: 'Alocar bloco',
      WRITE_DATA: 'Escrever bloco de dados',
      UPDATE_DIR: 'Atualizar diretório (índice)',
      UPDATE_INODE: 'Atualizar inode',
      COMMIT: 'Commit (TX confirmada)'
    };

    function setMode(m){ state.mode = m; render(); }

    // -------------- Utilidades de visualização --------------
    function renderJournal(){
      const wrap = $('#journal'); wrap.innerHTML='';
      if (!state.journal.length) wrap.append(el('div','small muted','⇦ Nenhuma entrada. Use “Carregar Demo”.'));
      state.journal.forEach(j => {
        const card = el('div','card');
        const top = el('div','row');
        top.append(el('strong',null,`TX${j.tx} · ${KIND_LABEL[j.kind]||j.kind}`));
        const badge = el('span',`pill state ${clsFor(j.state)}`,j.state);
        top.append(badge);
        card.append(top);

        const kv = el('div','kvs');
        for (const [k,v] of Object.entries(j.payload||{})){
          kv.append(el('div','k',k));
          kv.append(el('div','v',JSON.stringify(v)));
        }
        if (Object.keys(j.payload||{}).length) card.append(kv);
        wrap.append(card);
      });
    }

    function clsFor(s){
      return s==='PENDING'?'state-pending':
             s==='COMMITTED'?'state-committed':
             s==='APPLIED'?'state-applied':'state-dropped';
    }

    function renderDir(){
      const wrap = $('#dir'); wrap.innerHTML='';
      if (!Object.keys(state.dir).length) wrap.append(el('div','small muted','⇦ Diretório vazio.'));
      Object.entries(state.dir).forEach(([name,inodeId])=>{
        const c = el('div','card');
        c.append(el('div',null,`<strong>${name}</strong> → inode <code>${inodeId}</code>`));
        wrap.append(c);
      });
    }

    function renderInodes(){
      const wrap = $('#inodes'); wrap.innerHTML='';
      const keys = Object.keys(state.inodes);
      if (!keys.length) wrap.append(el('div','small muted','⇦ Nenhum inode alocado.'));
      keys.forEach((inodeId)=>{
        const ino = state.inodes[inodeId];
        const c = el('div','card');
        c.append(el('div',null,`<strong>inode ${inodeId}</strong> <span class="small">(${ino.name}) · ver ${ino.ver}</span>`));
        const kv = el('div','kvs');
        kv.append(el('div','k','size')); kv.append(el('div','v',ino.size+' bytes'));
        kv.append(el('div','k','blocks')); kv.append(el('div','v','['+ino.blocks.join(', ')+']'));
        c.append(kv);
        wrap.append(c);
      });
    }

    function renderBlocks(){
      const wrap = $('#blocks'); wrap.innerHTML='';
      if (!Object.keys(state.blocks).length) wrap.append(el('div','small muted','⇦ Nenhum bloco de dados.'));
      Object.entries(state.blocks).forEach(([id,data])=>{
        const c = el('div','card');
        c.append(el('div',null,`<strong>Bloco ${id}</strong>`));
        const kv = el('div','kvs');
        kv.append(el('div','k','conteúdo')); kv.append(el('div','v',JSON.stringify(data)));
        wrap.append(c);
      });
    }

    function renderTimeline(){
      const tl = $('#timeline'); tl.innerHTML='';
      timeline.forEach(t => tl.append(el('span','tag',t)));
    }

    function render(){
      $('#mode').value = state.mode;
      renderJournal();
      renderDir();
      renderInodes();
      renderBlocks();
      renderTimeline();
    }

    // ---------------------- Máquina de Execução ----------------------

    function loadDemo(){
      reset();
      const tx = 1;
      const inodeId = 1001; // fictício

      pushJournal({ tx, kind:'BEGIN_TX', payload:{ file:'A.txt', inode: inodeId } });
      pushJournal({ tx, kind:'ALLOC_BLOCK', payload:{ block:1 } });
      pushJournal({ tx, kind:'WRITE_DATA', payload:{ block:1, data:'A-hello', toDisk: state.mode==='ordered' } });
      pushJournal({ tx, kind:'ALLOC_BLOCK', payload:{ block:2 } });
      pushJournal({ tx, kind:'WRITE_DATA', payload:{ block:2, data:'A-world', toDisk: state.mode==='ordered' } });
      pushJournal({ tx, kind:'UPDATE_DIR', payload:{ name:'A.txt', inode: inodeId } });
      pushJournal({ tx, kind:'UPDATE_INODE', payload:{ inode: inodeId, name:'A.txt', size:12, blocks:[1,2] } });
      pushJournal({ tx, kind:'COMMIT', payload:{} });
      timeline.push('Programa carregado');
      render();
    }

    function pushJournal(e){
      e.id = state.journal.length + 1;
      e.state = 'PENDING';
      state.journal.push(e);
    }

    function step(){
      if (state.crashed) return; // nada acontece durante crash
      const next = state.journal.find(j => j.state==='PENDING');
      if (!next){ timeline.push('Nada a executar'); renderTimeline(); return; }

      switch(next.kind){
        case 'BEGIN_TX':
          next.state = 'APPLIED';
          timeline.push('TX inicia: criação de A.txt');
          break;
        case 'ALLOC_BLOCK':
          // apenas marcação didática; em FS real atualiza bitmap/segmento
          next.state = 'APPLIED';
          timeline.push(`Alocado bloco ${next.payload.block}`);
          break;
        case 'WRITE_DATA':
          if (state.mode==='full' && !next.payload.toDisk){
            next.state = 'APPLIED'; // fica no journal; será derramado no commit/recovery
            timeline.push(`BUFFER (journal): dados do bloco ${next.payload.block}`);
          } else {
            // ORDERED escreve dados em disco antes do commit (ou FULL pós-fsync/recovery)
            state.blocks[next.payload.block] = { file:'A.txt', data: next.payload.data };
            next.state = 'APPLIED';
            timeline.push(`DISK: escrito bloco ${next.payload.block}`);
          }
          break;
        case 'UPDATE_DIR':
          // atualização do diretório permanece lógica até commit
          next.state = 'APPLIED';
          timeline.push('Diretório: entrada preparada no journal');
          break;
        case 'UPDATE_INODE':
          next.state = 'APPLIED';
          timeline.push('Inode: metadados preparados no journal');
          break;
        case 'COMMIT':
          // FULL: derrama dados do journal
          if (state.mode==='full'){
            for (const e of state.journal.filter(x=>x.tx===next.tx && x.kind==='WRITE_DATA')){
              state.blocks[e.payload.block] = { file:'A.txt', data: e.payload.data };
            }
          }
          // aplicar diretório
          const dirUp = state.journal.find(x=>x.tx===next.tx && x.kind==='UPDATE_DIR');
          if (dirUp){ state.dir[dirUp.payload.name] = dirUp.payload.inode; }
          // aplicar inode
          const meta = state.journal.find(x=>x.tx===next.tx && x.kind==='UPDATE_INODE');
          if (meta){ state.inodes[meta.payload.inode] = { name: meta.payload.name, size: meta.payload.size, blocks: meta.payload.blocks.slice(), ver: (state.inodes[meta.payload.inode]?.ver||0)+1 }; }
          next.state = 'COMMITTED';
          timeline.push('Commit: TX confirmada');
          break;
      }
      render();
    }

    async function runAll(){
      if (state.crashed) return;
      while(state.journal.some(j=>j.state==='PENDING')){
        step();
        await sleep(420);
      }
    }

    function doFsync(){
      // efeito didático: garante que todos WRITE_DATA com toDisk=true estejam em disco
      // (no nosso modelo ORDERED isso já acontece por step, mas registramos a intenção)
      timeline.push('fsync(): dados garantidos em disco');
      renderTimeline();
    }

    function crash(){
      if (state.crashed) return;
      state.crashed = true;
      timeline.push('⚡ CRASH: falha simulada (energia)');
      renderTimeline();
    }

    function recovery(){
      if (!state.crashed){ timeline.push('Nenhuma falha a recuperar'); renderTimeline(); return; }
      // Releitura sequencial do journal
      const txIds = [...new Set(state.journal.map(j=>j.tx))];
      for (const tx of txIds){
        const hasCommit = state.journal.some(j=>j.tx===tx && j.kind==='COMMIT' && (j.state==='COMMITTED' || j.state==='APPLIED'));
        if (hasCommit){
          // REDO idempotente
          const dataEntries = state.journal.filter(j=>j.tx===tx && j.kind==='WRITE_DATA');
          if (state.mode==='full'){
            for (const e of dataEntries){ state.blocks[e.payload.block] = { file:'A.txt', data:e.payload.data }; }
          }
          const dirUp = state.journal.find(j=>j.tx===tx && j.kind==='UPDATE_DIR');
          if (dirUp){ state.dir[dirUp.payload.name] = dirUp.payload.inode; }
          const meta = state.journal.find(j=>j.tx===tx && j.kind==='UPDATE_INODE');
          if (meta){ state.inodes[meta.payload.inode] = { name: meta.payload.name, size: meta.payload.size, blocks: meta.payload.blocks.slice(), ver: (state.inodes[meta.payload.inode]?.ver||0)+1 }; }
          markTx(tx,'APPLIED');
          timeline.push(`♻ Recovery: REDO TX${tx}`);
        } else {
          // DROP: transação não confirmada
          markTx(tx,'DROPPED');
          timeline.push(`♻ Recovery: DROP TX${tx}`);
        }
      }
      state.crashed = false;
      render();
    }

    function markTx(tx,finalState){
      for (const j of state.journal.filter(x=>x.tx===tx)){
        if (j.state==='PENDING') j.state = finalState;
      }
    }

    function sleep(ms){ return new Promise(r=>setTimeout(r,ms)); }

    function reset(){
      state.crashed = false; state.dir = {}; state.inodes = {}; state.blocks = {}; state.journal = []; timeline.length = 0; render();
    }

    // ---------------------- Eventos UI ----------------------
    $('#mode').addEventListener('change', e=> setMode(e.target.value));
    $('#demo').addEventListener('click', loadDemo);
    $('#fsync').addEventListener('click', doFsync);
    $('#step').addEventListener('click', step);
    $('#run').addEventListener('click', runAll);
    $('#crash').addEventListener('click', crash);
    $('#recovery').addEventListener('click', recovery);
    $('#reset').addEventListener('click', reset);

    // Inicial
    render();
