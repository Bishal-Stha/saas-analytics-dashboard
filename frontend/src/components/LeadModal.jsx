import { useEffect, useState } from 'react';
import { STATUS_LABELS } from '../utils.js';

export default function LeadModal({
  open,
  mode,
  initialLead,
  categories,
  statuses,
  onClose,
  onSave,
}) {
  const [form, setForm] = useState({
    business_name: '',
    category: categories[0] || 'Bakery & Cafe',
    city: '',
    status: 'new',
    deal_value_usd: '0',
    notes: '',
  });
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setSubmitError('');
    if (mode === 'edit' && initialLead) {
      setForm({
        business_name: initialLead.business_name || '',
        category: initialLead.category || categories[0] || 'Bakery & Cafe',
        city: initialLead.city || '',
        status: initialLead.status || 'new',
        deal_value_usd: String(initialLead.deal_value_usd ?? 0),
        notes: initialLead.notes || '',
      });
    } else {
      setForm({
        business_name: '',
        category: categories[0] || 'Bakery & Cafe',
        city: '',
        status: 'new',
        deal_value_usd: '2500',
        notes: '',
      });
    }
  }, [open, mode, initialLead, categories]);

  if (!open) return null;

  const update = (key) => (e) => {
    setForm((prev) => ({ ...prev, [key]: e.target.value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const validate = () => {
    const next = {};
    if (!form.business_name.trim()) next.business_name = 'Business name is required.';
    if (!form.category.trim()) next.category = 'Category is required.';
    if (!form.city.trim()) next.city = 'City is required.';
    const value = Number(form.deal_value_usd);
    if (Number.isNaN(value) || value < 0) next.deal_value_usd = 'Enter a non-negative amount.';
    if (value > 1_000_000) next.deal_value_usd = 'Value must be $1,000,000 or less.';
    return next;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setSubmitError('');
    try {
      await onSave({
        business_name: form.business_name.trim(),
        category: form.category.trim(),
        city: form.city.trim(),
        status: form.status,
        deal_value_usd: Number(form.deal_value_usd),
        notes: form.notes.trim(),
      });
      onClose();
    } catch (err) {
      setSubmitError(err.message || 'Could not save lead.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="lead-modal-title">
      <div className="modal">
        <div className="modal-header">
          <h2 id="lead-modal-title">{mode === 'edit' ? 'Edit Lead' : 'Add New Lead'}</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="modal-body">
            {submitError && (
              <div className="alert alert-error" role="alert">
                <span>{submitError}</span>
              </div>
            )}

            <div className="field">
              <label htmlFor="lead-name">Business name</label>
              <input
                id="lead-name"
                type="text"
                placeholder="Oakwood Bakehouse"
                value={form.business_name}
                onChange={update('business_name')}
              />
              {errors.business_name && <span className="field-error">{errors.business_name}</span>}
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="lead-category">Category</label>
                <select id="lead-category" value={form.category} onChange={update('category')}>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {errors.category && <span className="field-error">{errors.category}</span>}
              </div>

              <div className="field">
                <label htmlFor="lead-city">City</label>
                <input
                  id="lead-city"
                  type="text"
                  placeholder="Portland, OR"
                  value={form.city}
                  onChange={update('city')}
                />
                {errors.city && <span className="field-error">{errors.city}</span>}
              </div>
            </div>

            <div className="form-row-2">
              <div className="field">
                <label htmlFor="lead-status">Status</label>
                <select id="lead-status" value={form.status} onChange={update('status')}>
                  {statuses.map((st) => (
                    <option key={st} value={st}>
                      {STATUS_LABELS[st] || st}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="lead-value">Deal value (USD)</label>
                <input
                  id="lead-value"
                  type="number"
                  min="0"
                  max="1000000"
                  step="50"
                  value={form.deal_value_usd}
                  onChange={update('deal_value_usd')}
                />
                {errors.deal_value_usd && <span className="field-error">{errors.deal_value_usd}</span>}
              </div>
            </div>

            <div className="field" style={{ marginBottom: 0 }}>
              <label htmlFor="lead-notes">Notes</label>
              <textarea
                id="lead-notes"
                placeholder="Outreach context (fake demo notes only)"
                value={form.notes}
                onChange={update('notes')}
              />
            </div>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : mode === 'edit' ? 'Save Changes' : 'Create Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
