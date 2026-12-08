import React, { useEffect, useState, useCallback } from 'react';
import { Settings, Save, CheckCircle2 } from 'lucide-react';
import Card from '../../components/Card';
import { api } from '../../services/api';
import { LoadingState, ErrorState } from '../../components/StateBlocks';

export default function AdminSettingsPage() {
  const [threshold, setThreshold] = useState(200);
  const [settingMeta, setSettingMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const loadSettings = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getSettings();
      setThreshold(res.alert_threshold ?? 200);
      const row = res.settings?.find((s) => s.setting_key === 'alert_threshold');
      setSettingMeta(row || null);
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to load settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSavedMsg('');
    try {
      const res = await api.updateSettings(threshold);
      setSettingMeta(res.setting || null);
      setSavedMsg(res.message || 'Settings saved and audited.');
    } catch (e) {
      setError(e?.response?.data?.detail || 'Failed to update threshold.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState label="Loading platform settings…" accent="text-amber-400" />;

  return (
    <div className="max-w-2xl space-y-4">
      {error && <ErrorState message={error} onRetry={loadSettings} />}

      <Card title="Alert Threshold Settings" icon={Settings}>
        <form onSubmit={handleSave} className="space-y-5 text-xs">
          <div className="rounded-xl border border-violet-500/30 bg-slate-950/80 p-4 text-slate-300 leading-relaxed">
            The MySQL <code className="text-amber-300">check_aqi_threshold</code> trigger reads{' '}
            <code className="text-amber-300">settings.alert_threshold</code> dynamically on every sensor insert.
            Updating this value immediately changes when alerts fire and writes an audit row to{' '}
            <code className="text-amber-300">auth_audit_log</code> via <code className="text-amber-300">trg_settings_update_audit</code>.
          </div>

          <div>
            <label htmlFor="alert-threshold-input" className="block text-sm font-semibold text-white mb-2">
              AQI Alert Threshold (50 – 500)
            </label>
            <div className="flex items-center gap-3">
              <input
                id="alert-threshold-input"
                type="number"
                min={50}
                max={500}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-40 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-base font-mono font-bold text-amber-300 outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-violet-500 px-4 py-2 text-xs font-bold text-slate-950 hover:opacity-95 disabled:opacity-60"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Saving…' : 'Save Threshold'}
              </button>
            </div>
          </div>

          {settingMeta && (
            <div className="text-xs text-slate-400 border-t border-slate-800 pt-3">
              Last updated at <span className="font-mono text-slate-200">{settingMeta.updated_at}</span>
              {settingMeta.updated_by_username && (
                <> by <span className="font-semibold text-amber-300">{settingMeta.updated_by_username}</span></>
              )}
            </div>
          )}

          {savedMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              {savedMsg}
            </div>
          )}
        </form>
      </Card>
    </div>
  );
}
