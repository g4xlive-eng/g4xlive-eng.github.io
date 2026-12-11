import type { CalendarEvent, EventSource } from '../types';
import { addCalendarDays, addTradingDays, previousTradingDay } from './calendar';
export const INDEX_MEMBERSHIP_VERIFIED_AT='2026-11-02';
export interface IndexMembershipChange {
  id:string;index:'sp500'|'nasdaq100';indexName:string;
  announcementDate:string;announcementTime?:string;
  effectiveDate:string;effectiveTime?:string;effectiveSession:'before-open'|'after-close'|'unknown';
  additions:{ticker:string;name:string}[];deletions:{ticker:string;name:string}[];
  reason:string;source:EventSource;notes:string[];
}
export const INDEX_MEMBERSHIP_CHANGES:IndexMembershipChange[]=[
  {
    "id": "sp500-20261104-okta-kenvue",
    "index": "sp500",
    "announcementDate": "2026-10-30",
    "effectiveDate": "2026-11-04",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "OKTA",
        "name": "Okta Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "KVUE",
        "name": "Kenvue Inc."
      }
    ],
    "reason": "Kimberly-Clark Corporation 收购 Kenvue；公告称仍须满足最终交割条件。Okta 从 S&P MidCap 400 晋升至 S&P 500。",
    "notes": [
      "公告明确为 2026-11-04 开盘前生效；未给出单独的钟点。",
      "实际生效仍须留意最终交割条件及后续修订。",
      "同一公告中的 GKOS、MGRC 等属于其他指数，不计入本记录。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-10-30-Okta-Set-to-Join-S-P-500-Others-to-Join-S-P-MidCap-400-and-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20261001-vylor-add",
    "index": "sp500",
    "announcementDate": "2026-10-01",
    "effectiveDate": "2026-10-01",
    "effectiveSession": "unknown",
    "additions": [
      {
        "ticker": "VYLR",
        "name": "Vylor Inc."
      }
    ],
    "deletions": [],
    "reason": "Corteva 完成 Vylor 分拆；Vylor 于 10 月 1 日加入 S&P 500。",
    "notes": [
      "公告使用 was added，表示此项已经生效。",
      "不将 VYLR 的 10/1 加入和 CTVA 的 10/6 剔除错误配成同日替换。",
      "本项具体生效时段尚未单独核实。",
      "VYLR 10/6 行业分类变更属于分类维护，不是第二次加入指数。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-10-01-Vylor-Added-to-the-S-P-500-Twilio-Set-to-Join-S-P-500-Others-to-Join-S-P-MidCap-400-and-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20261006-corteva-delete",
    "index": "sp500",
    "announcementDate": "2026-10-01",
    "effectiveDate": "2026-10-06",
    "effectiveSession": "before-open",
    "additions": [],
    "deletions": [
      {
        "ticker": "CTVA",
        "name": "Corteva Inc."
      }
    ],
    "reason": "Corteva 分拆 Vylor 后的指数维护安排。",
    "notes": [
      "与 10/1 的 VYLR 加入分日期保存。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-10-01-Vylor-Added-to-the-S-P-500-Twilio-Set-to-Join-S-P-500-Others-to-Join-S-P-MidCap-400-and-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20261006-twilio-wbd",
    "index": "sp500",
    "announcementDate": "2026-10-01",
    "effectiveDate": "2026-10-06",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "TWLO",
        "name": "Twilio Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "WBD",
        "name": "Warner Bros. Discovery Inc."
      }
    ],
    "reason": "公告称 S&P 500 成分公司 Paramount Skydance Corporation 正收购 Warner Bros. Discovery，仍须满足最终交割条件。",
    "notes": [
      "WBD 在 Nasdaq-100 的剔除生效日为 10/9，不能合并成同一指数事件。",
      "同文的 QRVO、OLN、FORM、WK 等非 S&P 500 变更已排除。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-10-01-Vylor-Added-to-the-S-P-500-Twilio-Set-to-Join-S-P-500-Others-to-Join-S-P-MidCap-400-and-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20260921-quarterly",
    "index": "sp500",
    "announcementDate": "2026-09-04",
    "effectiveDate": "2026-09-21",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "BE",
        "name": "Bloom Energy Corporation"
      },
      {
        "ticker": "P",
        "name": "Everpure Inc."
      },
      {
        "ticker": "ILMN",
        "name": "Illumina Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "TAP",
        "name": "Molson Coors Beverage Company"
      },
      {
        "ticker": "TTD",
        "name": "The Trade Desk Inc."
      },
      {
        "ticker": "BLDR",
        "name": "Builders FirstSource Inc."
      }
    ],
    "reason": "季度指数调整，使各指数成分更符合相应市值区间。",
    "notes": [
      "加入和剔除为一组，不推断三个一对一替换关系。",
      "Everpure 的代码按本次官方公告保存为 P。",
      "同文 DELL、PANW、ANET、SNDK 对应 S&P 100 调整，不误记为本次加入 S&P 500。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-09-04-Bloom-Energy,-Illumina,-and-Everpure-Set-to-Join-S-P-500-Others-to-Join-S-P-100,-S-P-MidCap-400,-and-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20260818-reddit-avalonbay",
    "index": "sp500",
    "announcementDate": "2026-08-13",
    "effectiveDate": "2026-08-18",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "RDDT",
        "name": "Reddit Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "AVB",
        "name": "AvalonBay Communities Inc."
      }
    ],
    "reason": "Equity Residential 收购 AvalonBay，仍须满足最终交割条件。",
    "notes": [
      "公告称交易后的 EQR 将更名/换代码为 Vivmark Residential / VMRK，仍留在 S&P 500；不将此当成另一次公司纳入。",
      "同文 SUI/WBS 属于 S&P MidCap 400。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-08-13-Reddit-Set-to-Join-S-P-500-and-Sun-Communities-to-Join-S-P-MidCap-400",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "sp500-20260805-ferguson-ea",
    "index": "sp500",
    "announcementDate": "2026-07-31",
    "effectiveDate": "2026-08-05",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "FERG",
        "name": "Ferguson Enterprises Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "EA",
        "name": "Electronic Arts Inc."
      }
    ],
    "reason": "由 Public Investment Fund、Silver Lake 和 Affinity Partners 组成的财团收购 Electronic Arts，仍须满足最终交割条件。",
    "notes": [
      "同文 ADIG/HTZ 属于 S&P SmallCap 600，已排除。"
    ],
    "indexName": "标普500",
    "source": {
      "name": "S&P Dow Jones Indices / S&P Global 官方公告",
      "url": "https://press.spglobal.com/2026-07-31-Ferguson-Enterprises-Set-to-Join-S-P-500-and-ADI-Global-Distribution-to-Join-S-P-SmallCap-600",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "nasdaq100-20261009-moderna-wbd",
    "index": "nasdaq100",
    "announcementDate": "2026-10-01",
    "effectiveDate": "2026-10-09",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "MRNA",
        "name": "Moderna, Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "WBD",
        "name": "Warner Bros. Discovery, Inc."
      }
    ],
    "reason": "Nasdaq 官方临时替换公告；原文未单列调整原因。",
    "notes": [
      "按官方公告日期记录为 2026-10-01；具体发布分钟未单独核实。",
      "名单与生效日期可通过下方 Nasdaq 官方公告 PDF 核对。",
      "不将 S&P 对 WBD 的原因写成 Nasdaq 原文已明确的原因。"
    ],
    "indexName": "纳指100",
    "source": {
      "name": "Nasdaq, Inc. 官方新闻稿 PDF",
      "url": "https://ir.nasdaq.com/node/111076/pdf",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "nasdaq100-20260622-quarterly",
    "index": "nasdaq100",
    "announcementDate": "2026-06-11",
    "effectiveDate": "2026-06-22",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "ALAB",
        "name": "Astera Labs, Inc."
      },
      {
        "ticker": "CRWV",
        "name": "CoreWeave, Inc."
      },
      {
        "ticker": "NBIS",
        "name": "Nebius Group N.V."
      },
      {
        "ticker": "RKLB",
        "name": "Rocket Lab Corporation"
      },
      {
        "ticker": "TER",
        "name": "Teradyne, Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "CHTR",
        "name": "Charter Communications, Inc."
      },
      {
        "ticker": "CTSH",
        "name": "Cognizant Technology Solutions Corporation"
      },
      {
        "ticker": "INSM",
        "name": "Insmed Incorporated"
      },
      {
        "ticker": "VRSK",
        "name": "Verisk Analytics, Inc."
      },
      {
        "ticker": "ZS",
        "name": "Zscaler, Inc."
      }
    ],
    "reason": "Nasdaq-100 六月季度调整。",
    "notes": [
      "只记录本次原文列出的五进五出，不采用与其矛盾的二手名单。",
      "加入与剔除按批次保存，不推断逐一替换关系。",
      "较旧历史实例，不表示已覆盖其后所有变更。"
    ],
    "indexName": "纳指100",
    "source": {
      "name": "Nasdaq, Inc. 官方新闻稿 PDF",
      "url": "https://ir.nasdaq.com/node/110541/pdf",
      "verifiedAt": "2026-11-02"
    }
  },
  {
    "id": "nasdaq100-20260120-walmart-astrazeneca",
    "index": "nasdaq100",
    "announcementDate": "2026-01-09",
    "effectiveDate": "2026-01-20",
    "effectiveSession": "before-open",
    "additions": [
      {
        "ticker": "WMT",
        "name": "Walmart Inc."
      }
    ],
    "deletions": [
      {
        "ticker": "AZN",
        "name": "AstraZeneca PLC"
      }
    ],
    "reason": "Nasdaq 官方替换公告。",
    "notes": [
      "网页 URL 以 1/10 结尾，公告 Published 字段为 1/9 20:00 EST。",
      "历史示例；不表示完整年度名单变更数据库。"
    ],
    "indexName": "纳指100",
    "source": {
      "name": "Nasdaq, Inc. 官方新闻稿",
      "url": "https://www.nasdaq.com/press-release/walmart-inc-join-nasdaq-100-indexr-beginning-january-20th-2026-2026-01-10",
      "verifiedAt": "2026-11-02"
    }
  }
];
/** Membership facts are a dated, bounded official snapshot, not a live feed. */
export function generateIndexMembershipEvents(year:number):CalendarEvent[]{
  if(!Number.isInteger(year))return [];
  return INDEX_MEMBERSHIP_CHANGES.flatMap(change=>(['announcement','effective'] as const).map(node=>{
    const date=node==='announcement'?change.announcementDate:change.effectiveDate;
    const time=node==='announcement'?change.announcementTime:change.effectiveTime;
    const add=change.additions.map(item=>item.ticker).join('、'),remove=change.deletions.map(item=>item.ticker).join('、');
    const names=[add?`纳入 ${add}`:'',remove?`剔除 ${remove}`:''].filter(Boolean).join(' / ');
    // The member list was not known before its actual announcement. Do not
    // backfill identified tickers into an earlier inferred preparation window.
    const proposed=addTradingDays(date,-5);
    const beforeStart=node==='announcement'?date:(proposed<change.announcementDate?change.announcementDate:proposed);
    const prior=previousTradingDay(date);
    const beforeEnd=prior>=beforeStart?prior:beforeStart;
    const label=node==='announcement'?'名单公告':'成分变更生效';
    const session=change.effectiveSession==='before-open'?'开盘前生效':change.effectiveSession==='after-close'?'收盘后生效':'生效时刻待核验';
    return {id:`index-membership-${change.id}-${node}`,ruleId:`index-membership-${change.index}`,title:`${change.indexName}｜${names} · ${label}`,subtitle:`已公告名单 · ${node==='effective'?session:'公开公告日期'} · 非单纯权重调整`,date,...(time?{time}:{}),category:'institutional',impact:'high',importance:5,certainty:'official',source:change.source,symbols:[...new Set([...change.additions,...change.deletions].map(item=>item.ticker).concat(change.index==='sp500'?['SPX','SPY','IVV','VOO','RSP']:['NDX','QQQ','QQQM']))],
      indexChange:{changeId:change.id,index:change.index,indexName:change.indexName,node,announcementDate:change.announcementDate,effectiveDate:change.effectiveDate,effectiveSession:change.effectiveSession,additions:change.additions,deletions:change.deletions,reason:change.reason,notes:change.notes},
      description:`官方公告日 ${change.announcementDate}；生效日 ${change.effectiveDate}（${session}）。${names}。${change.reason}。${change.notes.join(' ')} 名单是公开事实；跟踪资金执行、价格方向和提前交易仍需独立证据，不视为已观测到机构仓位。`,
      stages:{before:{start:beforeStart,end:beforeEnd,title:node==='announcement'?'名单公开前不回填公司':'公告后核验窗口',description:node==='announcement'?'本条只从实际公告日起保留明确名单；公告之前的规则观察窗口不包含已知成分结果。':'从公告后核对公司代码、所属指数、生效时段和任何修订；不把推断的资金交易当作事实。',checks:['核对本次官方最终名单及对应指数','分别记录新增、删除、公告日与生效日','名单公开之前不假定已知纳入或剔除公司']},during:{start:date,end:date,title:label,description:node==='announcement'?'核对原始公告与发布日期，记录官方公布的增删及生效安排。':`按官方${session}安排核对实际成员，不将开盘核对节点编为官方精确变更分钟。`,checks:['核对纳入和剔除公司代码，避免指数名称混用','确认是否并购、分拆、例行重构或临时替换','核对公告是否有延期、撤回或更正']},after:{start:addCalendarDays(date,1),end:addTradingDays(date,5),title:'名单与市场响应复核',description:'核对官方变更是否实施；观察价格、成交和跟踪误差，不把指数纳入自动等同上涨。',checks:['核对最终成分及是否修订','比较相关公司和指数的完整常规盘反应','只有数据齐备才作事件后验证，缺项保持待验证']}}} satisfies CalendarEvent;
  })).filter(event=>event.date.startsWith(`${year}-`)).sort((a,b)=>a.date.localeCompare(b.date)||(a.time||'').localeCompare(b.time||'')||a.id.localeCompare(b.id));
}
export function indexMembershipSessionLabel(event:CalendarEvent):string{
  if(event.time)return `${event.time} ET`;
  if(!event.indexChange)return '时刻待核验';
  if(event.indexChange.node==='announcement')return '公告日 · 时刻待核验';
  return event.indexChange.effectiveSession==='before-open'?'开盘前生效':event.indexChange.effectiveSession==='after-close'?'收盘后生效':'生效日 · 时刻待核验';
}
export function indexMembershipCompactLabel(event:CalendarEvent,mobile=false):string {
  const info=event.indexChange;if(!info)return event.title;
  const short=(rows:{ticker:string;name:string}[])=>rows.length?rows[0].ticker+(rows.length>1?`等${rows.length}`:''):'';
  const changes=[info.additions.length?`+${short(info.additions)}`:'',info.deletions.length?`−${short(info.deletions)}`:''].filter(Boolean).join(' / ');
  return mobile?changes:`${info.indexName} ${changes} · ${info.node==='announcement'?'公告':'生效'}`;
}
