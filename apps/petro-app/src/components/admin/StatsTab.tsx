/**
 * StatsTab — admin-only "Statistics" tab.
 * Calls admin-actions edge function (action: get_visit_stats) and displays
 * total devices, DAU/WAU/MAU, PWA installs, and a recent-50 device table.
 */
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Smartphone, Users, TrendingUp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { format, parseISO } from 'date-fns';
import { ar } from 'date-fns/locale';

interface Stats {
  total_devices: number;
  dau: number;
  wau: number;
  mau: number;
  pwa_installs: number;
  recent_50: any[];
}

interface Props {
  password: string;
}

export const StatsTab = ({ password }: Props) => {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr(null);
    try {
      const { data, error } = await supabase.functions.invoke('admin-actions', {
        body: { action: 'get_visit_stats', password },
      });
      if (error) throw error;
      setStats(data);
    } catch (e: any) {
      setErr(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const StatCard = ({ icon: Icon, label, value, color }: any) => (
    <Card>
      <CardContent className="pt-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full ${color} flex items-center justify-center`}>
            <Icon className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="text-2xl font-black">{loading ? '…' : (value ?? '-')}</div>
            <div className="text-xs text-muted-foreground">{label}</div>
          </div>
        </div>
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-bold">إحصائيات الاستخدام</h3>
        <Button variant="outline" size="sm" onClick={load} disabled={loading}>
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> تحديث
        </Button>
      </div>

      {err && <div className="text-sm text-destructive">{err}</div>}

      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
        <StatCard icon={Users} label="إجمالي الأجهزة" value={stats?.total_devices} color="bg-blue-500" />
        <StatCard icon={TrendingUp} label="نشط اليوم" value={stats?.dau} color="bg-green-500" />
        <StatCard icon={TrendingUp} label="نشط الأسبوع" value={stats?.wau} color="bg-cyan-500" />
        <StatCard icon={TrendingUp} label="نشط الشهر" value={stats?.mau} color="bg-purple-500" />
        <StatCard icon={Smartphone} label="مثبّت كـPWA" value={stats?.pwa_installs} color="bg-amber-500" />
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-bold">أحدث 50 جهاز</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="text-right py-2 px-2">الجهاز</th>
                  <th className="text-right py-2 px-2">أول زيارة</th>
                  <th className="text-right py-2 px-2">آخر زيارة</th>
                  <th className="text-right py-2 px-2">زيارات</th>
                  <th className="text-right py-2 px-2">PWA</th>
                  <th className="text-right py-2 px-2">لغة</th>
                </tr>
              </thead>
              <tbody>
                {(stats?.recent_50 || []).map((r: any) => (
                  <tr key={r.device_id} className="border-b border-border/50">
                    <td className="py-2 px-2 font-mono text-[10px]">{r.device_id.substring(0, 16)}…</td>
                    <td className="py-2 px-2">{r.first_seen ? format(parseISO(r.first_seen), 'd MMM HH:mm', { locale: ar }) : '-'}</td>
                    <td className="py-2 px-2">{r.last_seen ? format(parseISO(r.last_seen), 'd MMM HH:mm', { locale: ar }) : '-'}</td>
                    <td className="py-2 px-2 text-center font-bold">{r.visit_count}</td>
                    <td className="py-2 px-2">{r.is_pwa ? '✓' : '-'}</td>
                    <td className="py-2 px-2">{r.language?.toUpperCase()}</td>
                  </tr>
                ))}
                {!loading && (stats?.recent_50 || []).length === 0 && (
                  <tr><td colSpan={6} className="text-center py-4 text-muted-foreground">لا توجد بيانات بعد</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
