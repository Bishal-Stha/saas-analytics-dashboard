import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import {
  STATUS_COLORS,
  STATUS_LABELS,
  formatCurrency,
  formatFullDate,
} from '../utils.js';
import LeadModal from './LeadModal.jsx';

const PAGE_SIZE = 12;

export default function LeadsView({ categories, statuses, onDataChanged }) {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [page, setPage] = useState(0);

  const [leads, setLeads] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [editingLead, setEditingLead] = useState(null);

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const id = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(0);
    }, 250);
    return () => clearTimeout(id);
  }, [searchInput]);

  const fetchLeads = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await api.listLeads({
        search: debouncedSearch,
        status: statusFilter,
        category: categoryFilter,
        limit: PAGE_SIZE,
        offset: page * PAGE_SIZE,
      });
      setLeads(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      setError(err.message || 'Failed to load leads.');
    } finally {
      setLoading(false);
    }
  }, [debouncedSearch, statusFilter, categoryFilter, page]);

  useEffect(() => {
    fetchLeads();
  }, [fetchLeads]);

  const clearFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setStatusFilter('');
    setCategoryFilter('');
    setPage(0);
  };

  const openCreate = () => {
    setModalMode('create');
    setEditingLead(null);
    setModalOpen(true);
  };

  const openEdit = (lead) => {
    setModalMode('edit');
    setEditingLead(lead);
    setModalOpen(true);
  };

  const handleSave = async (payload) => {
    if (modalMode === 'edit' && editingLead) {
      await api.updateLead(editingLead.id, payload);
    } else {
      await api.createLead(payload);
    }
    await fetchLeads();
    onDataChanged();
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setError('');
    try {
      await api.deleteLead(deleteTarget.id);
      setDeleteTarget(null);
      if (leads.length === 1 && page > 0) {
        setPage((p) => p - 1);
      } else {
        await fetchLeads();
      }
      onDataChanged();
    } catch (err) {
      setError(err.message || 'Failed to delete lead.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const hasFilters = Boolean(debouncedSearch || statusFilter || categoryFilter);

  return (
    <section className="card">
      <div className="card-header">
        <div>
          <h2 className="card-title">Leads Directory</h2>
          <p className="card-subtitle">
            {total} matching lead{total === 1 ? '' : 's'} (strictly scoped to your account)
          </p>
        </div>
        <button type="button" className="btn btn-primary" onClick={openCreate}>
          + New Lead
        </button>
      </div>

      <div className="toolbar">
        <input
          type="search"
          className="toolbar-search"
          aria-label="Search leads"
          placeholder="Search business, city, or notes…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All statuses</option>
          {statuses.map((st) => (
            <option key={st} value={st}>
              {STATUS_LABELS[st] || st}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(0);
          }}
        >
          <option value="">All categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        {hasFilters && (
          <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
            Clear
          </button>
        )}
      </div>

      {error && (
        <div className="alert alert-error" role="alert">
          <span>{error}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={fetchLeads}>
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="state-card" style={{ border: 0 }}>
          <div className="spinner" />
          <p>Loading leads…</p>
        </div>
      ) : leads.length === 0 ? (
        <div className="state-card" style={{ border: 0 }}>
          <h3>{hasFilters ? 'No matching leads' : 'No leads yet'}</h3>
          <p>
            {hasFilters
              ? 'Try clearing or adjusting your search and filters.'
              : 'Add your first local-business lead to start tracking your outreach pipeline.'}
          </p>
          {hasFilters ? (
            <button type="button" className="btn btn-secondary" onClick={clearFilters}>
              Clear Filters
            </button>
          ) : (
            <button type="button" className="btn btn-primary" onClick={openCreate}>
              + Add First Lead
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Deal Value</th>
                  <th>Added</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {leads.map((lead) => {
                  const color = STATUS_COLORS[lead.status] || '#64748b';
                  return (
                    <tr key={lead.id}>
                      <td>
                        <div className="lead-name">{lead.business_name}</div>
                        <div className="lead-sub">{lead.city}</div>
                      </td>
                      <td>{lead.category}</td>
                      <td>
                        <span
                          className="status-pill"
                          style={{ background: `${color}18`, color }}
                        >
                          <span className="status-dot" style={{ background: color }} />
                          {STATUS_LABELS[lead.status] || lead.status}
                        </span>
                      </td>
                      <td className="num-cell">{formatCurrency(lead.deal_value_usd)}</td>
                      <td style={{ color: '#64748b', whiteSpace: 'nowrap' }}>
                        {formatFullDate(lead.created_at)}
                      </td>
                      <td>
                        <div className="actions-cell">
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => openEdit(lead)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            style={{ color: '#dc2626' }}
                            onClick={() => setDeleteTarget(lead)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span>
              Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
            </span>
            <div className="pagination-controls">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page === 0}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </button>
              <span>
                Page {page + 1} / {totalPages}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page + 1 >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}

      <LeadModal
        open={modalOpen}
        mode={modalMode}
        initialLead={editingLead}
        categories={categories}
        statuses={statuses}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
      />

      {deleteTarget && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-title">
          <div className="modal" style={{ maxWidth: 420 }}>
            <div className="modal-header">
              <h2 id="delete-title">Delete Lead?</h2>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close"
              >
                ✕
              </button>
            </div>
            <div className="modal-body">
              <p style={{ margin: 0, lineHeight: 1.5, color: '#334155' }}>
                Remove <strong>{deleteTarget.business_name}</strong> ({deleteTarget.city}) from your
                pipeline? This action cannot be undone.
              </p>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting…' : 'Delete Lead'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
