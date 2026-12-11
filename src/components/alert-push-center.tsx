'use client';

import { useEffect, useState } from 'react';
import { BellRing, CheckCircle2, Play, RefreshCw, Save, Send, ShieldCheck, Sparkles } from 'lucide-react';
import './google-intelligence.css';

interface ChannelStatus {
  configured: boolean;
  masked: string;
  source: 'db' | 'env' | 'none';
}

interface LedgerRow {
  dedupe_key: string;
  event_id: string;
  channel: string;
  title: string;
  stars: number;
  status: string;
  response_detail: string;
  sent_at: string;
}

interface AlertPublicConfig {
  enabled: boolean;
  minStars: number;
  pushPreMarketBriefing: boolean;
  watchOnly: boolean;
  enableGeminiSearchGrounding: boolean;
  geminiModel: string;
  channels: {
    google_chat: ChannelStatus;
    wecom: ChannelStatus;
    pushplus: ChannelStatus;
    serverchan: ChannelStatus;
  };
  gemini: ChannelStatus;
  activeChannels: string[];
  ledger: LedgerRow[];
  durable: boolean;
}

const CHANNEL_NAMES: Record<string, string> = {
  google_chat: 'Google Chat Space',
  wecom: '企业微信群机器人（微信同步）',
  pushplus: 'PushPlus（个人微信服务号）',
  serverchan: 'Server酱（个人微信）',
};

export default function AlertPushCenter() {
  const [config, setConfig] = useState<AlertPublicConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<'' | 'save' | 'test' | 'patrol'>('');
  const [banner, setBanner] = useState<{ kind: 'info' | 'success' | 'warn'; text: string } | null>(null);

  const [enabled, setEnabled] = useState(true);
  const [minStars, setMinStars] = useState(4);
  const [pushPreMarketBriefing, setPushPreMarketBriefing] = useState(true);
  const [enableGeminiSearchGrounding, setEnableGeminiSearchGrounding] = useState(false);
  const [geminiModel, setGeminiModel] = useState('gemini-2.5-flash');

  const [googleChatWebhookUrl, setGoogleChatWebhookUrl] = useState('');
  const [wecomWebhookUrl, setWecomWebhookUrl] = useState('');
  const [pushplusToken, setPushplusToken] = useState('');
  const [serverchanSendKey, setServerchanSendKey] = useState('');
  const [geminiApiKey, setGeminiApiKey] = useState('');
  const [refreshTempOnPatrol, setRefreshTempOnPatrol] = useState(true);

  const applyLoadedConfig = (data: AlertPublicConfig) => {
    setConfig(data);
    setEnabled(data.enabled);
    setMinStars(data.minStars);
    setPushPreMarketBriefing(data.pushPreMarketBriefing);
    setEnableGeminiSearchGrounding(data.enableGeminiSearchGrounding);
    setGeminiModel(data.geminiModel || 'gemini-2.5-flash');
    setGoogleChatWebhookUrl(data.channels.google_chat.masked || '');
    setWecomWebhookUrl(data.channels.wecom.masked || '');
    setPushplusToken(data.channels.pushplus.masked || '');
    setServerchanSendKey(data.channels.serverchan.masked || '');
    setGeminiApiKey(data.gemini.masked || '');
  };

  const isStaticHost = process.env.NEXT_PUBLIC_STATIC_HOST === 'true';

  const loadConfig = async () => {
    setLoading(true);
    try {
      let res: Response;
      if (isStaticHost) {
        res = await fetch(`/api-static/alerts-config.json?t=${Date.now()}`, { cache: 'no-store' });
      } else {
        res = await fetch('/api/alerts/config', { cache: 'no-store' });
        if (res.status === 404) res = await fetch(`/api-static/alerts-config.json?t=${Date.now()}`, { cache: 'no-store' });
      }
      if (!res.ok) throw new Error(`读取推送配置失败 (${res.status})`);
      const loaded = await res.json();
      applyLoadedConfig(loaded);
      if (isStaticHost) {
        try {
          const localRaw = localStorage.getItem('icmf-local-push-Draft');
          if (localRaw) {
            const draft = JSON.parse(localRaw);
            if (draft.googleChatWebhookUrl) setGoogleChatWebhookUrl(draft.googleChatWebhookUrl);
            if (draft.pushplusToken) setPushplusToken(draft.pushplusToken);
            if (draft.serverchanSendKey) setServerchanSendKey(draft.serverchanSendKey);
          }
        } catch { /* optional local draft */ }
      }
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '无法连接后端预警推送接口' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadConfig();
  }, []);

  const handleSave = async () => {
    setBusy('save');
    setBanner(null);
    try {
      if (isStaticHost) {
        localStorage.setItem('icmf-local-push-Draft', JSON.stringify({ googleChatWebhookUrl, pushplusToken, serverchanSendKey }));
        setBanner({
          kind: 'success',
          text: '已保存在当前浏览器用于即时测试。若需 7×24 云端关机自动推送，请在 GitHub 仓库 Settings → Secrets and variables → Actions（或在 Antigravity 对话安全卡片）中保存 GOOGLE_CHAT_WEBHOOK_URL / WECOM_WEBHOOK_URL / PUSHPLUS_TOKEN，GitHub Actions 将每 15 分钟自动巡检推送！',
        });
        return;
      }
      const res = await fetch('/api/alerts/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          enabled,
          minStars,
          pushPreMarketBriefing,
          enableGeminiSearchGrounding,
          geminiModel,
          googleChatWebhookUrl,
          wecomWebhookUrl,
          pushplusToken,
          serverchanSendKey,
          geminiApiKey,
        }),
      });
      if (!res.ok) throw new Error(`保存失败 (${res.status})`);
      const updated = await res.json();
      applyLoadedConfig(updated);
      setBanner({
        kind: 'success',
        text: `配置已安全保存至服务端 SQLite（当前已激活 ${updated.activeChannels.length} 个推送通道；密钥已在服务端脱敏保管）。`,
      });
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '保存配置失败' });
    } finally {
      setBusy('');
    }
  };

  const handleTest = async () => {
    setBusy('test');
    setBanner(null);
    try {
      if (isStaticHost) {
        const sentList: string[] = [];
        if (googleChatWebhookUrl && googleChatWebhookUrl.startsWith('https://chat.googleapis.com/')) {
          const r = await fetch(googleChatWebhookUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: JSON.stringify({ text: '【ICMF 美股预警 ★★★★★】Google Chat 通道联调成功！后续云端 GitHub Actions 巡检将自动推送 4/5 星美股事件与盘前简报。' }),
          });
          if (r.ok) sentList.push('Google Chat');
        }
        if (pushplusToken && !pushplusToken.includes('****')) {
          const r = await fetch('https://www.pushplus.plus/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ token: pushplusToken, title: '【ICMF ★★★★★】微信推送连通验证', content: 'ICMF 美股事件监测预警通道已连通！', template: 'markdown' }),
          });
          if (r.ok) sentList.push('PushPlus 微信');
        }
        if (serverchanSendKey && !serverchanSendKey.includes('****')) {
          const r = await fetch(`https://sctapi.ftqq.com/${encodeURIComponent(serverchanSendKey)}.send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title: 'ICMF 美股预警连通验证', desp: 'ICMF 美股事件监测预警通道已连通！' }),
          });
          if (r.ok) sentList.push('Server酱 微信');
        }
        if (sentList.length) {
          setBanner({ kind: 'success', text: `浏览器直连测试卡片已送达：${sentList.join('、')}！（企业微信 Webhook 因微信跨域策略需在后台 GitHub Actions / Cloud Run 触发）` });
        } else {
          setBanner({ kind: 'warn', text: '请先在下方填入 Google Chat Webhook、PushPlus Token 或 Server酱 SendKey（企业微信 Webhook 请在 Antigravity 对话凭证卡片或 GitHub Actions Secrets 配置后台推送）。' });
        }
        return;
      }
      const res = await fetch('/api/alerts/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ channel: 'all' }),
      });
      const data = await res.json();
      await loadConfig();
      if (data.ok) {
        const summary = (data.results || [])
          .map((r: { channel: string; status: string; detail: string }) => `${CHANNEL_NAMES[r.channel] || r.channel}: ${r.status} (${r.detail})`)
          .join('；');
        setBanner({ kind: 'success', text: `测试预警已发出！${summary}` });
      } else {
        const detail = data.results?.[0]?.detail || '尚未填写任何 Google Chat 或微信推送凭证';
        setBanner({ kind: 'warn', text: `测试未送达：${detail}。请先在下方填入至少一个通道凭证并点击“保存配置”。` });
      }
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '发送测试失败' });
    } finally {
      setBusy('');
    }
  };

  const handlePatrolNow = async () => {
    setBusy('patrol');
    setBanner(null);
    try {
      if (isStaticHost) {
        await loadConfig();
        setBanner({ kind: 'success', text: '已同步读取 GitHub Actions 云端最新一次全源自动巡检快照（云端工作流在美股交易日每 20 分钟自动运行并更新全站数据与推送）。' });
        return;
      }
      const res = await fetch('/api/alerts/patrol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          force: true,
          refreshTemperature: refreshTempOnPatrol,
          temperatureScope: 'priority',
        }),
      });
      if (!res.ok) throw new Error(`巡检请求失败 (${res.status})`);
      const data = await res.json();
      await loadConfig();
      const sentCount = (data.dispatched || []).filter((d: { delivery: { status: string }[] }) =>
        d.delivery?.some(x => x.status === 'sent')
      ).length;
      setBanner({
        kind: 'success',
        text: `全源巡检完成（官方日程 ${data.sourcesSummary?.calendarOk} 源、事件扫描 ${data.sourcesSummary?.catalystOk} 源、FRED 宏观 ${data.sourcesSummary?.macroCount} 项、温度截至 ${data.sourcesSummary?.temperatureAsOf}）：共评估 ${data.candidatesEvaluated} 条高星信号，新增推送 ${sentCount} 条（其余已由幂等账本自动去重）。`,
      });
    } catch (err) {
      setBanner({ kind: 'warn', text: err instanceof Error ? err.message : '执行巡检失败' });
    } finally {
      setBusy('');
    }
  };

  const renderBadge = (st?: ChannelStatus) => {
    if (!st?.configured) return <span className="gi-status-dot off">未配置</span>;
    return <span className="gi-status-dot on"><CheckCircle2 size={13} />已激活 ({st.source === 'env' ? '环境变量' : '数据库保管'})</span>;
  };

  return (
    <section className="gi-panel" aria-labelledby="push-center-heading">
      <header className="gi-header">
        <div>
          <h2 id="push-center-heading"><BellRing size={28} />Google Chat 与微信主动预警推送中心</h2>
          <p>
            服务端保管密钥、幂等账本防重复打扰。监测到美股 4/5 星 SEC 8-K 异常披露、国会法案/听证进展、BIS 规则或宏观阈值异动时自动结合个股温度推送。
          </p>
        </div>
        <div className="gi-actions">
          <button type="button" className="gi-btn primary" disabled={!!busy} onClick={() => void handleSave()}>
            <Save size={16} />{busy === 'save' ? '保存中…' : '保存配置'}
          </button>
          <button type="button" className="gi-btn" disabled={!!busy} onClick={() => void handleTest()}>
            <Send size={16} />{busy === 'test' ? '发送中…' : '发送测试卡片'}
          </button>
          <button type="button" className="gi-btn accent" disabled={!!busy} onClick={() => void handlePatrolNow()}>
            <Play size={16} className={busy === 'patrol' ? 'gi-spin' : ''} />
            {busy === 'patrol' ? '全源扫描与研判中…' : '立即执行全源巡检并推送'}
          </button>
        </div>
      </header>

      {banner && <div className={`gi-banner ${banner.kind}`} role="status">{banner.text}</div>}

      {loading && !config ? (
        <div className="gi-section">正在读取服务端预警配置与推送账本…</div>
      ) : (
        <>
          <section className="gi-section" aria-label="推送通道与AI密钥配置">
            <div className="gi-section-head">
              <h3><ShieldCheck size={21} />一、推送通道与 Google Gemini 研判凭证（服务端安全脱敏保管）</h3>
              <small>任填其一即可工作，也可同时开启 Google Chat + 微信双通道；留空或保持 **** 不变不会覆盖已有密钥</small>
            </div>

            <div className="gi-form-grid">
              <div className="gi-field">
                <label htmlFor="gchat-url">
                  <span>1. Google Chat Space Webhook</span>
                  {renderBadge(config?.channels.google_chat)}
                </label>
                <input
                  id="gchat-url"
                  type="text"
                  placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                  value={googleChatWebhookUrl}
                  onChange={e => setGoogleChatWebhookUrl(e.target.value)}
                />
                <small>获取方式：在 Google Chat 打开目标聊天室（Space）→ 点击顶部名称 →「应用和集成 (Apps &amp; integrations)」→「添加 Webhook」，复制链接粘贴即可（支持富文本卡片与原文按钮）。</small>
              </div>

              <div className="gi-field">
                <label htmlFor="wecom-url">
                  <span>2. 企业微信群机器人 Webhook（推荐微信方案）</span>
                  {renderBadge(config?.channels.wecom)}
                </label>
                <input
                  id="wecom-url"
                  type="text"
                  placeholder="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=..."
                  value={wecomWebhookUrl}
                  onChange={e => setWecomWebhookUrl(e.target.value)}
                />
                <small>获取方式：企业微信建单人内部群 → 右上角添加「群机器人」复制 Webhook；在「我 → 设置 → 微信插件」扫码关注后，**个人微信即可直接实时弹窗收消息**，免费且无条数限制。</small>
              </div>

              <div className="gi-field">
                <label htmlFor="pushplus-token">
                  <span>3. PushPlus（推送加）Token（免企业微信直推公众号）</span>
                  {renderBadge(config?.channels.pushplus)}
                </label>
                <input
                  id="pushplus-token"
                  type="text"
                  placeholder="输入 32 位 PushPlus Token（如 9a8b7c...）"
                  value={pushplusToken}
                  onChange={e => setPushplusToken(e.target.value)}
                />
                <small>获取方式：微信扫码登录 pushplus.plus 关注公众号，复制一对一 Token 填入即可在个人微信服务号收到 Markdown 预警。</small>
              </div>

              <div className="gi-field">
                <label htmlFor="serverchan-key">
                  <span>4. Server酱 SendKey（备选微信通道）</span>
                  {renderBadge(config?.channels.serverchan)}
                </label>
                <input
                  id="serverchan-key"
                  type="text"
                  placeholder="输入 SCT 开头的 SendKey（如 SCT123456T...）"
                  value={serverchanSendKey}
                  onChange={e => setServerchanSendKey(e.target.value)}
                />
                <small>获取方式：登录 sct.ftqq.com 微信扫码绑定，复制 SendKey 即可推送至微信。</small>
              </div>

              <div className="gi-field" style={{ gridColumn: '1 / -1' }}>
                <label htmlFor="gemini-key">
                  <span><Sparkles size={16} style={{ verticalAlign: 'text-bottom', marginRight: 4 }} />5. Google Gemini API Key（可选：开启 AI 双层深度冲击归因 &amp; 搜索核查）</span>
                  {renderBadge(config?.gemini)}
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 10 }}>
                  <input
                    id="gemini-key"
                    type="password"
                    placeholder="AIzaSy...（留空则自动使用内置 ICMF 确定性规则+温度交叉引擎）"
                    value={geminiApiKey}
                    onChange={e => setGeminiApiKey(e.target.value)}
                  />
                  <select aria-label="Gemini主力模型选择" value={geminiModel} onChange={e => setGeminiModel(e.target.value)}>
                    <option value="gemini-2.5-flash">日常扫描：Gemini 2.5 Flash（5星自动升 Pro）</option>
                    <option value="gemini-2.5-pro">全程深度：Gemini 2.5 Pro</option>
                  </select>
                </div>
                <small>填入 Google AI Studio (`aistudio.google.com/apikey`) 密钥后：4星常规事件由 Flash 秒级结构化提取传导链，5星重磅事件与每日《盘前简报》自动调用 Pro 结合个股温度（过热/融冰）深度研判。不填密钥也能 100% 依靠内置规则引擎稳定推送。</small>
              </div>
            </div>

            <div className="gi-switches">
              <label>
                <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} />
                启用自动预警推送
              </label>
              <label>
                最低触发星级：
                <select value={minStars} onChange={e => setMinStars(Number(e.target.value))} style={{ padding: '4px 8px', borderRadius: 4 }}>
                  <option value={4}>4 星及以上（重点 + 核心）</option>
                  <option value={5}>仅 5 星（S级核心重磅）</option>
                  <option value={3}>3 星及以上（含常规周期）</option>
                </select>
              </label>
              <label>
                <input type="checkbox" checked={pushPreMarketBriefing} onChange={e => setPushPreMarketBriefing(e.target.checked)} />
                允许定时推送每日《盘前简报》
              </label>
              <label>
                <input type="checkbox" checked={enableGeminiSearchGrounding} onChange={e => setEnableGeminiSearchGrounding(e.target.checked)} />
                开启 Gemini Google Search 联网核查
              </label>
              <label>
                <input type="checkbox" checked={refreshTempOnPatrol} onChange={e => setRefreshTempOnPatrol(e.target.checked)} />
                手动巡检时同步更新重点资产常规盘温度
              </label>
            </div>
          </section>

          <section className="gi-section" aria-label="幂等去重推送账本">
            <div className="gi-section-head">
              <h3><RefreshCw size={20} />二、最近推送与幂等去重账本（SQLite 持久化）</h3>
              <small>同一事件在同一状态/日期下只向每个通道推送一次，杜绝重复刷屏</small>
            </div>
            {!config?.ledger?.length ? (
              <p className="muted">尚无推送记录。填入上方任一通道凭证后，点击「保存配置」→「发送测试卡片」即可验证弹窗效果。</p>
            ) : (
              <div className="gi-table-wrap">
                <table className="gi-table">
                  <thead>
                    <tr>
                      <th>时间 (UTC)</th>
                      <th>推送通道</th>
                      <th>星级</th>
                      <th>预警标题</th>
                      <th>状态</th>
                      <th>响应详情</th>
                    </tr>
                  </thead>
                  <tbody>
                    {config.ledger.map(row => (
                      <tr key={row.dedupe_key}>
                        <td>{row.sent_at.replace('T', ' ').slice(0, 19)}</td>
                        <td><strong>{CHANNEL_NAMES[row.channel] || row.channel}</strong></td>
                        <td>{'★'.repeat(Math.max(1, Math.min(5, row.stars || 4)))}</td>
                        <td>{row.title}</td>
                        <td>
                          <span className={`gi-signal-tag ${row.status === 'sent' ? 'calm' : 'risk_off'}`}>
                            {row.status === 'sent' ? '已送达' : row.status}
                          </span>
                        </td>
                        <td><small>{row.response_detail}</small></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  );
}
