import React, { useEffect, useState } from 'react';
import { Calendar, CheckCircle2, PlusCircle, Trash2, Ticket } from 'lucide-react';
import { adminFetch as fetch } from '../lib/adminApi';
import { CatalogBadge, CatalogCard, CatalogChip, CatalogEmpty, CatalogGrid, CatalogToolbar } from './catalog/CatalogBrowser';

type Guest = {
  id?: string;
  name: string;
  image: string;
  sort_order?: number;
};

type EventItem = {
  id: string;
  title: string;
  typeLabel: string;
  category: string;
  age: string;
  venue: string;
  city: string;
  day: string;
  month: string;
  weekday: string;
  priceCfa: number;
  priceLabel: string;
  description: string;
  images: string[];
  featured: boolean;
  active: boolean;
  paymentPhone: string;
  paymentLabel: string;
  gate: string;
  startTime: string;
  guests: Guest[];
};

type TicketItem = {
  id: string;
  eventId: string;
  qty: number;
  total: number;
  buyerNome: string;
  buyerTelefone: string;
  buyerGenero: string;
  status: 'awaiting_confirmation' | 'confirmed' | 'cancelled';
  code: string;
  created_at: string;
  event: {
    id: string;
    title: string;
    day: string;
    month: string;
    city: string;
  } | null;
};

const emptyForm = {
  title: '',
  typeLabel: 'Show',
  category: 'show',
  age: '12+',
  venue: '',
  city: 'Bissau',
  day: '',
  month: '',
  weekday: '',
  priceCfa: '',
  priceLabel: '',
  description: '',
  images: '',
  featured: false,
  active: true,
  paymentPhone: '245955000111',
  paymentLabel: 'Orange Money / MTN',
  gate: 'A01',
  startTime: '21:00',
  guestsText: '',
};

function guestsToText(guests: Guest[]) {
  return guests.map((g) => `${g.name}|${g.image || ''}`).join('\n');
}

function parseGuestsText(text: string): Guest[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const [name, image = ''] = line.split('|').map((s) => s.trim());
      return { name, image, sort_order: index };
    })
    .filter((g) => g.name);
}

const statusLabel: Record<string, string> = {
  awaiting_confirmation: 'Aguardando confirmação',
  confirmed: 'Confirmado',
  cancelled: 'Cancelado',
};

export default function EventsPanel({
  apiBaseUrl,
  styles,
}: {
  apiBaseUrl: string;
  styles: Record<string, React.CSSProperties>;
}) {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [ticketFilter, setTicketFilter] = useState<'all' | 'awaiting_confirmation' | 'confirmed'>('awaiting_confirmation');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [section, setSection] = useState<'events' | 'tickets'>('events');
  const [formOpen, setFormOpen] = useState(false);

  const fetchEvents = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/events`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Não foi possível carregar eventos.');
        setEvents([]);
        return;
      }
      setEvents(result.data || []);
    } catch {
      setErrorMsg('Sem ligação ao backend. Confirme se migrations/events.sql foi executado.');
    } finally {
      setLoading(false);
    }
  };

  const fetchTickets = async () => {
    try {
      const q =
        ticketFilter === 'all' ? '' : `?status=${encodeURIComponent(ticketFilter)}`;
      const response = await fetch(`${apiBaseUrl}/api/admin/tickets${q}`);
      const result = await response.json();
      if (!response.ok || !result.success) {
        setTickets([]);
        return;
      }
      setTickets(result.data || []);
    } catch {
      setTickets([]);
    }
  };

  useEffect(() => {
    void fetchEvents();
  }, [apiBaseUrl]);

  useEffect(() => {
    void fetchTickets();
  }, [apiBaseUrl, ticketFilter]);

  const startEdit = (event: EventItem) => {
    setEditingId(event.id);
    setForm({
      title: event.title,
      typeLabel: event.typeLabel,
      category: event.category,
      age: event.age,
      venue: event.venue,
      city: event.city,
      day: event.day,
      month: event.month,
      weekday: event.weekday,
      priceCfa: String(event.priceCfa ?? 0),
      priceLabel: event.priceLabel,
      description: event.description,
      images: (event.images || []).join('\n'),
      featured: !!event.featured,
      active: event.active !== false,
      paymentPhone: event.paymentPhone || '',
      paymentLabel: event.paymentLabel || '',
      gate: event.gate || 'A01',
      startTime: event.startTime || '21:00',
      guestsText: guestsToText(event.guests || []),
    });
    setSection('events');
    setFormOpen(true);
    window.setTimeout(() => {
      document.getElementById('event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm);
    setFormOpen(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      const payload = {
        title: form.title,
        typeLabel: form.typeLabel,
        category: form.category,
        age: form.age,
        venue: form.venue,
        city: form.city,
        day: form.day,
        month: form.month,
        weekday: form.weekday,
        priceCfa: Number(form.priceCfa) || 0,
        priceLabel: form.priceLabel,
        description: form.description,
        images: form.images
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        featured: form.featured,
        active: form.active,
        paymentPhone: form.paymentPhone,
        paymentLabel: form.paymentLabel,
        gate: form.gate,
        startTime: form.startTime,
        guests: parseGuestsText(form.guestsText),
      };

      const url = editingId
        ? `${apiBaseUrl}/api/admin/events/${editingId}`
        : `${apiBaseUrl}/api/admin/events`;
      const response = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao guardar evento.');
        return;
      }
      resetForm();
      await fetchEvents();
    } catch {
      setErrorMsg('Sem ligação ao backend.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Remover este evento?')) return;
    try {
      await fetch(`${apiBaseUrl}/api/admin/events/${id}`, { method: 'DELETE' });
      await fetchEvents();
    } catch {
      setErrorMsg('Erro ao remover evento.');
    }
  };

  const updateTicketStatus = async (id: string, status: 'confirmed' | 'cancelled') => {
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/tickets/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao atualizar bilhete.');
        return;
      }
      await fetchTickets();
    } catch {
      setErrorMsg('Erro ao atualizar bilhete.');
    }
  };

  const handleDeleteTicket = async (id: string, code: string) => {
    if (!window.confirm(`Remover o bilhete aprovado ${code}? Esta ação não pode ser desfeita.`)) {
      return;
    }
    try {
      const response = await fetch(`${apiBaseUrl}/api/admin/tickets/${id}`, {
        method: 'DELETE',
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        setErrorMsg(result.message || 'Erro ao remover bilhete.');
        return;
      }
      await fetchTickets();
    } catch {
      setErrorMsg('Erro ao remover bilhete.');
    }
  };

  return (
    <div>
      <div style={styles.topHeader}>
        <div>
          <h2 style={styles.headerTitle}>Eventos & Bilhetes</h2>
          <p style={styles.headerSubtitle}>
            Crie concertos, defina o número de pagamento e confirme comprovativos enviados pelos clientes.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            style={{
              ...styles.refreshButton,
              ...(section === 'events' ? { background: '#0D47A1', color: '#fff' } : {}),
            }}
            onClick={() => setSection('events')}
          >
            <Calendar size={16} /> Eventos
          </button>
          <button
            type="button"
            style={{
              ...styles.refreshButton,
              ...(section === 'tickets' ? { background: '#0D47A1', color: '#fff' } : {}),
            }}
            onClick={() => setSection('tickets')}
          >
            <Ticket size={16} /> Bilhetes
          </button>
          <button
            type="button"
            style={styles.refreshButton}
            onClick={() => {
              void fetchEvents();
              void fetchTickets();
            }}
          >
            Atualizar
          </button>
        </div>
      </div>

      {errorMsg ? (
        <div style={{ ...styles.chartBox, color: '#B71C1C', marginBottom: 16 }}>{errorMsg}</div>
      ) : null}

      {section === 'events' ? (
        <>
          <div className="gm-catalog-section">
            <CatalogToolbar
              title={loading ? 'Eventos (a carregar...)' : 'Eventos'}
              count={events.length}
              addLabel="Adicionar evento"
              formOpen={formOpen}
              onAdd={() => {
                setEditingId(null);
                setForm(emptyForm);
                setFormOpen(true);
                window.setTimeout(() => {
                  document.getElementById('event-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 50);
              }}
              onCancel={resetForm}
            />
            {events.length === 0 && !loading ? (
              <CatalogEmpty>Nenhum evento ainda. Clique em Adicionar evento.</CatalogEmpty>
            ) : (
              <CatalogGrid>
                {events.map((event) => (
                  <CatalogCard
                    key={event.id}
                    image={event.images?.[0]}
                    faded={event.active === false}
                    title={event.title}
                    subtitle={`${event.typeLabel} · ${event.venue} · ${event.day} ${event.month} · ${event.startTime}`}
                    badges={(
                      <>
                        <CatalogBadge tone="purple">{event.priceLabel || `${event.priceCfa} CFA`}</CatalogBadge>
                        {event.featured ? <CatalogBadge tone="warn">Destaque</CatalogBadge> : null}
                        <CatalogBadge tone={event.active !== false ? 'ok' : 'neutral'}>
                          {event.active !== false ? 'Ativo' : 'Inativo'}
                        </CatalogBadge>
                      </>
                    )}
                    actions={(
                      <>
                        <CatalogChip onClick={() => startEdit(event)}>Editar</CatalogChip>
                        <CatalogChip tone="danger" onClick={() => void handleDelete(event.id)}>
                          <Trash2 size={14} /> Apagar
                        </CatalogChip>
                      </>
                    )}
                  />
                ))}
              </CatalogGrid>
            )}
          </div>

          {formOpen ? (
          <form id="event-form" style={styles.propertyForm} onSubmit={handleSubmit}>
            <div style={styles.formSectionTitle}>
              <PlusCircle size={18} /> {editingId ? 'Editar evento' : 'Novo evento'}
            </div>

            <div style={styles.formGrid}>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Título</label>
                <input
                  style={styles.formInput}
                  value={form.title}
                  onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Tipo</label>
                <input
                  style={styles.formInput}
                  value={form.typeLabel}
                  onChange={(e) => setForm((p) => ({ ...p, typeLabel: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Categoria</label>
                <select
                  style={styles.formInput}
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                >
                  <option value="show">Show</option>
                  <option value="festival">Festival</option>
                  <option value="noite">Noite</option>
                  <option value="atividade">Atividade</option>
                </select>
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Idade</label>
                <input
                  style={styles.formInput}
                  value={form.age}
                  onChange={(e) => setForm((p) => ({ ...p, age: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Local / Venue</label>
                <input
                  style={styles.formInput}
                  value={form.venue}
                  onChange={(e) => setForm((p) => ({ ...p, venue: e.target.value }))}
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Cidade</label>
                <input
                  style={styles.formInput}
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Dia</label>
                <input
                  style={styles.formInput}
                  value={form.day}
                  onChange={(e) => setForm((p) => ({ ...p, day: e.target.value }))}
                  placeholder="22"
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Mês</label>
                <input
                  style={styles.formInput}
                  value={form.month}
                  onChange={(e) => setForm((p) => ({ ...p, month: e.target.value }))}
                  placeholder="AGO"
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Dia da semana</label>
                <input
                  style={styles.formInput}
                  value={form.weekday}
                  onChange={(e) => setForm((p) => ({ ...p, weekday: e.target.value }))}
                  placeholder="SEX"
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Preço (CFA)</label>
                <input
                  style={styles.formInput}
                  type="number"
                  min={0}
                  value={form.priceCfa}
                  onChange={(e) => setForm((p) => ({ ...p, priceCfa: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Label preço</label>
                <input
                  style={styles.formInput}
                  value={form.priceLabel}
                  onChange={(e) => setForm((p) => ({ ...p, priceLabel: e.target.value }))}
                  placeholder="3.500 CFA"
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Hora</label>
                <input
                  style={styles.formInput}
                  value={form.startTime}
                  onChange={(e) => setForm((p) => ({ ...p, startTime: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Gate</label>
                <input
                  style={styles.formInput}
                  value={form.gate}
                  onChange={(e) => setForm((p) => ({ ...p, gate: e.target.value }))}
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Nº pagamento (WhatsApp)</label>
                <input
                  style={styles.formInput}
                  value={form.paymentPhone}
                  onChange={(e) => setForm((p) => ({ ...p, paymentPhone: e.target.value }))}
                  placeholder="245955..."
                  required
                />
              </div>
              <div style={styles.inputGroup}>
                <label style={styles.formLabel}>Label pagamento</label>
                <input
                  style={styles.formInput}
                  value={form.paymentLabel}
                  onChange={(e) => setForm((p) => ({ ...p, paymentLabel: e.target.value }))}
                />
              </div>
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Descrição</label>
              <textarea
                style={{ ...styles.formInput, minHeight: 90 }}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
              />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>Imagens (1 URL por linha)</label>
              <textarea
                style={{ ...styles.formInput, minHeight: 80 }}
                value={form.images}
                onChange={(e) => setForm((p) => ({ ...p, images: e.target.value }))}
              />
            </div>

            <div style={styles.inputGroup}>
              <label style={styles.formLabel}>
                Convidados (1 por linha: Nome|URL da foto)
              </label>
              <textarea
                style={{ ...styles.formInput, minHeight: 80 }}
                value={form.guestsText}
                onChange={(e) => setForm((p) => ({ ...p, guestsText: e.target.value }))}
                placeholder={'Manecas Costa|https://...\nBandá|https://...'}
              />
            </div>

            <div style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 12 }}>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={form.featured}
                  onChange={(e) => setForm((p) => ({ ...p, featured: e.target.checked }))}
                />
                Destaque
              </label>
              <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                />
                Ativo
              </label>
            </div>

            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="submit"
                style={{
                  ...styles.refreshButton,
                  background: '#0D47A1',
                  color: '#fff',
                  opacity: saving ? 0.7 : 1,
                }}
                disabled={saving}
              >
                {saving ? 'A guardar...' : editingId ? 'Guardar alterações' : 'Criar evento'}
              </button>
              {editingId ? (
                <button type="button" style={styles.refreshButton} onClick={resetForm}>
                  Cancelar edição
                </button>
              ) : null}
            </div>
          </form>
          ) : null}
        </>
      ) : (
        <div style={styles.chartBox}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 12,
            }}
          >
            <h4 style={styles.chartTitle}>Pedidos de bilhete</h4>
            <select
              style={styles.formInput}
              value={ticketFilter}
              onChange={(e) =>
                setTicketFilter(e.target.value as typeof ticketFilter)
              }
            >
              <option value="awaiting_confirmation">Aguardando confirmação</option>
              <option value="confirmed">Confirmados</option>
              <option value="all">Todos</option>
            </select>
          </div>

          <table style={styles.adminTable}>
            <thead>
              <tr>
                <th style={styles.tableTh}>Código</th>
                <th style={styles.tableTh}>Evento</th>
                <th style={styles.tableTh}>Comprador</th>
                <th style={styles.tableTh}>Total</th>
                <th style={styles.tableTh}>Estado</th>
                <th style={styles.tableTh}>Ações</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((ticket) => (
                <tr key={ticket.id}>
                  <td style={styles.tableTd}>
                    <strong>{ticket.code}</strong>
                    <div style={{ fontSize: 12, color: '#8E8E93' }}>
                      ×{ticket.qty}
                    </div>
                  </td>
                  <td style={styles.tableTd}>{ticket.event?.title || ticket.eventId}</td>
                  <td style={styles.tableTd}>
                    {ticket.buyerNome}
                    <div style={{ fontSize: 12, color: '#8E8E93' }}>
                      {ticket.buyerTelefone} · {ticket.buyerGenero}
                    </div>
                  </td>
                  <td style={styles.tableTd}>
                    {Number(ticket.total).toLocaleString('pt-PT')} CFA
                  </td>
                  <td style={styles.tableTd}>{statusLabel[ticket.status] || ticket.status}</td>
                  <td style={styles.tableTd}>
                    {ticket.status === 'awaiting_confirmation' ? (
                      <>
                        <button
                          type="button"
                          style={{
                            ...styles.refreshButton,
                            background: '#2E7D32',
                            color: '#fff',
                          }}
                          onClick={() => void updateTicketStatus(ticket.id, 'confirmed')}
                        >
                          <CheckCircle2 size={14} /> Confirmar
                        </button>{' '}
                        <button
                          type="button"
                          style={{ ...styles.refreshButton, color: '#B71C1C' }}
                          onClick={() => void updateTicketStatus(ticket.id, 'cancelled')}
                        >
                          Cancelar
                        </button>
                      </>
                    ) : ticket.status === 'confirmed' ? (
                      <button
                        type="button"
                        style={{ ...styles.refreshButton, color: '#B71C1C' }}
                        onClick={() => void handleDeleteTicket(ticket.id, ticket.code)}
                      >
                        <Trash2 size={14} /> Remover
                      </button>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
              {!tickets.length ? (
                <tr>
                  <td style={styles.tableTd} colSpan={6}>
                    Sem bilhetes neste filtro.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
