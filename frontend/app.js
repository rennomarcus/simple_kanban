const e = React.createElement;
const { useState, useEffect } = React;

const api = {
  getColumns: async () => (await fetch(`/columns`)).json(),
  createColumn: async (name) =>
    (
      await fetch(`/columns`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      })
    ).json(),
  createCard: async (data) =>
    (
      await fetch(`/cards`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
    ).json(),
  updateCard: async (id, patch) =>
    (
      await fetch(`/cards/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      })
    ).json(),
  moveCard: async (id, to_column_id, position) =>
    (
      await fetch(
        `/cards/${id}/move?to_column_id=${to_column_id}${
          position !== undefined ? `&position=${position}` : ""
        }`,
        { method: "POST" }
      )
    ).json(),
  reorder: async (column_id, ids) =>
    (
      await fetch(`/cards/reorder?column_id=${column_id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ordered_card_ids: ids }),
      })
    ).json(),
  deleteCard: async (id) =>
    (await fetch(`/cards/${id}`, { method: "DELETE" })).json(),
  audit: async () => (await fetch(`/audit?limit=50`)).json(),
};

function CardEditor({ onCreate, columns }) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [label, setLabel] = useState("");
  const [columnId, setColumnId] = useState("");

  const submit = async () => {
    if (!title.trim()) return;
    await onCreate({
      title,
      content,
      label,
      column_id: columnId ? Number(columnId) : undefined,
    });
    setTitle("");
    setContent("");
    setLabel("");
    setColumnId("");
  };

  return e(
    "div",
    { className: "card" },
    e(
      "div",
      { className: "row" },
      e("input", {
        placeholder: "Card title",
        value: title,
        onChange: (e) => setTitle(e.target.value),
      }),
      e("input", {
        placeholder: "Label (optional)",
        value: label,
        onChange: (e) => setLabel(e.target.value),
      })
    ),
    e("textarea", {
      placeholder: "Content (optional)",
      value: content,
      onChange: (e) => setContent(e.target.value),
    }),
    e(
      "div",
      { className: "row" },
      e(
        "select",
        { value: columnId, onChange: (e) => setColumnId(e.target.value) },
        e("option", { value: "" }, "Default column"),
        ...columns.map((c) => e("option", { key: c.id, value: c.id }, c.name))
      ),
      e("button", { className: "primary", onClick: submit }, "Add Card")
    )
  );
}

function CardItem({ card, col, columns, onMove, onBump, onDelete, onUpdated }) {
  const { useState } = React;
  const [isEditing, setIsEditing] = React.useState(false);
  const [title, setTitle] = React.useState(card.title);
  const [content, setContent] = React.useState(card.content || "");
  const [label, setLabel] = React.useState(card.label || "");
  const [targetCol, setTargetCol] = React.useState(String(col.id));

  const save = async () => {
    // Only send changed fields
    const patch = {};
    if (title !== card.title) patch.title = title;
    if (content !== (card.content || "")) patch.content = content;
    if (label !== (card.label || "")) patch.label = label;

    // If column was changed via dropdown, let PATCH handle moves
    if (String(card.column_id) !== targetCol) {
      patch.column_id = Number(targetCol);
    }

    if (Object.keys(patch).length > 0) {
      await api.updateCard(card.id, patch);
    }
    setIsEditing(false);
    await onUpdated();
  };

  const cancel = () => {
    setTitle(card.title);
    setContent(card.content || "");
    setLabel(card.label || "");
    setTargetCol(String(col.id));
    setIsEditing(false);
  };

  if (!isEditing) {
    // View mode
    return React.createElement(
      "div",
      { className: "card" },
      React.createElement(
        "div",
        { className: "row" },
        React.createElement("strong", null, card.title),
        card.label
          ? React.createElement("span", { className: "label" }, card.label)
          : null
      ),
      React.createElement("div", null, card.content),
      React.createElement(
        "small",
        null,
        `Updated: ${new Date(card.updated_at).toLocaleString()}`
      ),
      React.createElement("hr"),
      React.createElement(
        "div",
        { className: "row" },
        React.createElement(
          "button",
          {
            title: "Move left",
            onClick: () => {
              const idx = columns.findIndex((c) => c.id === col.id);
              if (idx > 0) onMove(card.id, columns[idx - 1].id);
            },
          },
          "←"
        ),
        React.createElement(
          "button",
          {
            title: "Move right",
            onClick: () => {
              const idx = columns.findIndex((c) => c.id === col.id);
              if (idx < columns.length - 1)
                onMove(card.id, columns[idx + 1].id);
            },
          },
          "→"
        ),
        React.createElement(
          "button",
          { title: "Bump up", onClick: () => onBump(col.id, card.id, -1) },
          "↑"
        ),
        React.createElement(
          "button",
          { title: "Bump down", onClick: () => onBump(col.id, card.id, +1) },
          "↓"
        ),
        React.createElement(
          "button",
          { onClick: () => setIsEditing(true) },
          "Edit"
        ),
        React.createElement(
          "button",
          { title: "Delete", onClick: () => onDelete(card.id) },
          "Delete"
        )
      )
    );
  }

  // Edit mode
  return React.createElement(
    "div",
    { className: "card" },
    React.createElement(
      "div",
      { className: "row" },
      React.createElement("input", {
        placeholder: "Title",
        value: title,
        onChange: (e) => setTitle(e.target.value),
      }),
      React.createElement("input", {
        placeholder: "Label",
        value: label,
        onChange: (e) => setLabel(e.target.value),
      })
    ),
    React.createElement("textarea", {
      placeholder: "Content",
      value: content,
      onChange: (e) => setContent(e.target.value),
    }),
    React.createElement(
      "div",
      { className: "row" },
      React.createElement(
        "select",
        {
          value: targetCol,
          onChange: (e) => setTargetCol(e.target.value),
        },
        ...columns.map((c) =>
          React.createElement(
            "option",
            { key: c.id, value: String(c.id) },
            c.name
          )
        )
      ),
      React.createElement(
        "button",
        { className: "primary", onClick: save },
        "Save"
      ),
      React.createElement("button", { onClick: cancel }, "Cancel")
    )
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

  useEffect(() => {
    refresh();
    refreshAudit();
  }, []);

  const createColumn = async () => {
    if (!newCol.trim()) return;
    await api.createColumn(newCol.trim());
    setNewCol("");
    await refresh();
    await refreshAudit();
  };

  const createCard = async (data) => {
    await api.createCard(data);
    await refresh();
    await refreshAudit();
  };

  const moveCard = async (cardId, toColId) => {
    await api.moveCard(cardId, toColId);
    await refresh();
    await refreshAudit();
  };

  const bump = async (colId, cardId, dir) => {
    const col = columns.find((c) => c.id === colId);
    if (!col) return;
    const idx = col.cards.findIndex((c) => c.id === cardId);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= col.cards.length) return;
    const newOrder = [...col.cards];
    const [item] = newOrder.splice(idx, 1);
    newOrder.splice(newIdx, 0, item);
    await api.reorder(
      colId,
      newOrder.map((c) => c.id)
    );
    await refresh();
    await refreshAudit();
  };

  const deleteCard = async (id) => {
    await api.deleteCard(id);
    await refresh();
    await refreshAudit();
  };

  return e(
    "div",
    null,
    e("h1", null, "Simple Kanban"),
    e(
      "div",
      { className: "controls" },
      e("input", {
        placeholder: "New column name",
        value: newCol,
        onChange: (e) => setNewCol(e.target.value),
      }),
      e("button", { className: "primary", onClick: createColumn }, "Add Column")
    ),
    e(CardEditor, { onCreate: createCard, columns }),

    e(
      "div",
      { className: "board" },
      columns.map((col) =>
        e(
          "div",
          { key: col.id, className: "column" },
          e(
            "div",
            { className: "column-header" },
            e("strong", null, col.name),
            e("small", null, `${col.cards.length} cards`)
          ),
          col.cards.map((card) =>
            e(CardItem, {
              key: card.id,
              card,
              col,
              columns,
              onMove: moveCard,
              onBump: bump,
              onDelete: deleteCard,
              onUpdated: async () => {
                await refresh();
                await refreshAudit();
              },
            })
          )
        )
      )
    ),

    e(
      "div",
      { className: "audit" },
      e("h2", null, "Recent activity"),
      audit.map((a) =>
        e(
          "div",
          { key: a.id, className: "audit-item" },
          `${new Date(a.created_at).toLocaleString()} – ${a.entity_type}#${
            a.entity_id
          } ${a.action} ${a.details}`
        )
      )
    ),
    e(
      "footer",
      null,
      "Tip: Click ←/→ to move cards across columns and ↑/↓ to prioritize within a column."
    )
  );
}

ReactDOM.createRoot(document.getElementById("root")).render(e(Board));
