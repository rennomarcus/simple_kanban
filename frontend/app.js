const e = React.createElement;
const { useState, useEffect } = React;

const api = {
  getColumns: async () => (await fetch(`/columns`)).json(),
  createColumn: async (name) => (await fetch(`/columns`, {method:"POST", headers:{'Content-Type':'application/json'}, body:JSON.stringify({name})})).json(),
  createCard: async (data) => (await fetch(`/cards`, {method:"POST", headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)})).json(),
  updateCard: async (id, patch) => (await fetch(`/cards/${id}`, {method:"PATCH", headers:{'Content-Type':'application/json'}, body:JSON.stringify(patch)})).json(),
  moveCard: async (id, to_column_id, position) => (await fetch(`/cards/${id}/move?to_column_id=${to_column_id}${position!==undefined?`&position=${position}`:''}`, {method:"POST"})).json(),
  reorder: async (column_id, ids) => (await fetch(`/cards/reorder?column_id=${column_id}`, {method:"POST", headers:{'Content-Type':'application/json'}, body:JSON.stringify({ordered_card_ids: ids})})).json(),
  deleteCard: async (id) => (await fetch(`/cards/${id}`, {method:"DELETE"})).json(),
  audit: async () => (await fetch(`/audit?limit=50`)).json(),
};

function CardEditor({onCreate, columns}) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [label, setLabel] = useState("");
  const [columnId, setColumnId] = useState("");

  const submit = async () => {
    if (!title.trim()) return;
    await onCreate({title, content, label, column_id: columnId ? Number(columnId) : undefined});
    setTitle(""); setContent(""); setLabel(""); setColumnId("");
  };

  return e('div', {className:'card'},
    e('div', {className:'row'},
      e('input', {placeholder:'Card title', value:title, onChange:e=>setTitle(e.target.value)}),
      e('input', {placeholder:'Label (optional)', value:label, onChange:e=>setLabel(e.target.value)}),
    ),
    e('textarea', {placeholder:'Content (optional)', value:content, onChange:e=>setContent(e.target.value)}),
    e('div', {className:'row'},
      e('select', {value:columnId, onChange:e=>setColumnId(e.target.value)},
        e('option', {value:''}, 'Default column'),
        ...columns.map(c => e('option', {key:c.id, value:c.id}, c.name))
      ),
      e('button', {className:'primary', onClick:submit}, 'Add Card')
    ),
  );
}

function Board() {
  const [columns, setColumns] = useState([]);
  const [audit, setAudit] = useState([]);
  const [newCol, setNewCol] = useState("");

  const refresh = async () => {
    const cols = await api.getColumns();
    setColumns(cols);
  };
  const refreshAudit = async () => setAudit(await api.audit());

  useEffect(() => { refresh(); refreshAudit(); }, []);

  const createColumn = async () => {
    if(!newCol.trim()) return;
    await api.createColumn(newCol.trim());
    setNewCol("");
    await refresh(); await refreshAudit();
  };

  const createCard = async (data) => {
    await api.createCard(data);
    await refresh(); await refreshAudit();
  };

  const moveCard = async (cardId, toColId) => {
    await api.moveCard(cardId, toColId);
    await refresh(); await refreshAudit();
  };

  const bump = async (colId, cardId, dir) => {
    const col = columns.find(c => c.id === colId);
    if(!col) return;
    const idx = col.cards.findIndex(c => c.id === cardId);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= col.cards.length) return;
    const newOrder = [...col.cards];
    const [item] = newOrder.splice(idx,1);
    newOrder.splice(newIdx,0,item);
    await api.reorder(colId, newOrder.map(c => c.id));
    await refresh(); await refreshAudit();
  };

  const deleteCard = async (id) => {
    await api.deleteCard(id);
    await refresh(); await refreshAudit();
  };

  return e('div', null,
    e('h1', null, 'Simple Kanban'),
    e('div', {className:"controls"},
      e('input', {placeholder:"New column name", value:newCol, onChange:e=>setNewCol(e.target.value)}),
      e('button', {className:"primary", onClick:createColumn}, 'Add Column')
    ),
    e(CardEditor, {onCreate:createCard, columns}),

    e('div', {className:'board'},
      columns.map(col => e('div', {key:col.id, className:'column'},
        e('div', {className:'column-header'},
          e('strong', null, col.name),
          e('small', null, `${col.cards.length} cards`),
        ),
        col.cards.map(card => e('div', {key:card.id, className:'card'},
          e('div', {className:'row'},
            e('strong', null, card.title),
            card.label ? e('span', {className:'label'}, card.label) : null
          ),
          e('div', null, card.content),
          e('small', null, `Updated: ${new Date(card.updated_at).toLocaleString()}`),
          e('hr'),
          e('div', {className:'row'},
            e('button', {title:'Move left', onClick:()=>{
              const idx = columns.findIndex(c=>c.id===col.id);
              if(idx>0) moveCard(card.id, columns[idx-1].id);
            }}, '←'),
            e('button', {title:'Move right', onClick:()=>{
              const idx = columns.findIndex(c=>c.id===col.id);
              if(idx<columns.length-1) moveCard(card.id, columns[idx+1].id);
            }}, '→'),
            e('button', {title:'Bump up', onClick:()=>bump(col.id, card.id, -1)}, '↑'),
            e('button', {title:'Bump down', onClick:()=>bump(col.id, card.id, +1)}, '↓'),
            e('button', {title:'Delete', onClick:()=>deleteCard(card.id)}, 'Delete')
          )
        ))
      ))
    ),

    e('div', {className:'audit'},
      e('h2', null, 'Recent activity'),
      audit.map(a => e('div', {key:a.id, className:'audit-item'},
        `${new Date(a.created_at).toLocaleString()} – ${a.entity_type}#${a.entity_id} ${a.action} ${a.details}`
      ))
    ),
    e('footer', null, 'Tip: Click ←/→ to move cards across columns and ↑/↓ to prioritize within a column.')
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(e(Board));