'use client';
import type { CSSProperties } from 'react';
import type { CalendarEvent } from '@/types';
import { formatEventTime, getEventPhase, getMarketSession } from '@/lib/calendar';
import { visibleCalendarDays, compactEventTitle, mobileEventTitle } from '@/lib/calendar-layout';
import { getEventPriority } from '@/lib/event-priority';
import { getResearchImportance } from '@/lib/importance-level';
import { groupCalendarCells } from '@/lib/calendar-cell-groups';
import { corporateSessionLabel } from '@/lib/corporate-events';
import { indexMembershipCompactLabel, indexMembershipSessionLabel } from '@/lib/index-membership';
import './corporate-event-evidence.css';
import './importance-levels.css';
type Props = {
 month:string; selectedDate:string; today:string; week?:boolean; timezone?:string; selectedEventId?:string;
 getDayEvents:(date:string)=>CalendarEvent[]; onSelectDate:(date:string)=>void;
 onOpenEvent:(event:CalendarEvent,date:string)=>void; onMore:(date:string)=>void;
};
function cellSession(event:CalendarEvent,timezone:string){
 if(event.indexChange)return indexMembershipSessionLabel(event);
 if(event.time){try{const full=formatEventTime(event.date,event.time,timezone);return timezone==='America/New_York'?full.replace(/^\d{2}\/\d{2}\s*/,''):full;}catch{return '时间待核验';}}
 return event.corporate?corporateSessionLabel(event).replace(' · 分钟待核验','·分钟待核'):'全天';
}
export default function MonthCalendar({month,selectedDate,today,week,timezone='America/New_York',selectedEventId,getDayEvents,onSelectDate,onOpenEvent,onMore}:Props){
 const days=visibleCalendarDays(month,selectedDate,week),visibleCount=3;
 return <section className={`native-calendar ${week?'is-week-view':''}`} aria-label={`${month.slice(0,7)}${week?'周历':'月历'}`}>
  <div className="native-weekdays" aria-hidden="true">{['周日','周一','周二','周三','周四','周五','周六'].map((name,index)=><span key={name} className={index===0||index===6?'weekend':''}>{name}</span>)}</div>
  <div className="native-month-grid" style={{'--week-count':days.length/7} as CSSProperties}>
   {days.map((day,index)=>{const market=getMarketSession(day),events=getDayEvents(day),groups=groupCalendarCells(events),weekend=index%7===0||index%7===6,remaining=groups.length-visibleCount;
    return <article key={day} className={`native-day ${day.slice(0,7)!==month.slice(0,7)?'is-outside':''} ${weekend?'is-weekend':''} ${day===today?'is-today':''} ${day===selectedDate?'is-selected':''}`} onClick={()=>onSelectDate(day)}>
     <div className="native-day-heading"><button className="native-date-number" aria-label={`${day}，${events.length}个事件${market.holiday?`，${market.holiday}`:market.earlyClose?'，提前收盘':''}`} aria-current={day===today?'date':undefined} aria-pressed={day===selectedDate} onClick={e=>{e.stopPropagation();onSelectDate(day);}}>{Number(day.slice(-2))}</button><small className="native-market-tag">{market.earlyClose?'13:00 收盘':market.holiday&&!weekend?market.holiday:''}</small></div>
     <div className="native-day-events">{groups.slice(0,visibleCount).map(({event,members})=>{const priority=getEventPriority(event,today),importance=getResearchImportance(event,today),phase=getEventPhase(event,day),isWindow=event.date!==day,grouped=members.length>1;
      const title=grouped?event.title.replace(/财报公布|财报材料|财报电话会与指引|财报电话会与消费指引|财报电话会/g,'财报 / 电话会'):event.title;
      const compact=event.indexChange?indexMembershipCompactLabel(event):compactEventTitle(event.corporate?title.split(' · ')[0]:title),ticker=event.corporate?event.symbols[0]||'':'',displayTitle=ticker&&compact.startsWith(ticker)?compact.slice(ticker.length).trim():compact;
      const tone=event.date<today?'review':priority.urgency>=85?'urgent':priority.urgency>=65?'near':'planned',score=event.corporate?`市场传导${event.corporate.marketStars}星，行业传导${event.corporate.sectorStars}星`:`重要性${priority.stars}星`,time=cellSession(event,timezone);
      return <button key={event.id} className={`native-event importance-level importance-${importance.stars} ${event.category} urgency-${tone} ${event.corporate?'has-corporate-evidence':''} ${grouped?'is-financial-group':''} ${isWindow?'is-window':''} ${members.some(member=>selectedEventId===member.id)?'is-event-selected':''}`} title={`${title} · ${time} · ${isWindow?phase==='before'?'提前观察窗口':phase==='after'?'事后验证窗口':'执行窗口':'事件日'} · ${score} · ${importance.label} · ${priority.label}${grouped?' · 财报与电话会分别保留在当天日程':''}`} aria-label={`${title}，${day}，${time}，${score}，${importance.label}，${priority.label}${grouped?`，含${members.length}个独立节点`:''}${isWindow?'，研究观察窗口':''}`} onClick={e=>{e.stopPropagation();onOpenEvent(event,day);}}>
       <span className="native-event-main"><i className="native-category-dot" aria-hidden="true"/>{ticker&&<strong className="native-event-symbol">{ticker}</strong>}<span className="native-event-title">{isWindow?'· ':''}{displayTitle}</span></span>
       <span className="native-event-mobile-title"><span className="native-event-mobile-content">{event.indexChange?indexMembershipCompactLabel(event,true):ticker||mobileEventTitle(title)}</span><b className="native-event-mobile-priority" aria-hidden="true">★{importance.stars}</b></span>
       <span className="native-event-meta"><span className="native-event-session" title={time}>{isWindow?'研究窗口':time}</span><span className="native-event-stars" aria-hidden="true">{event.corporate?<><span className={`native-dual-score importance-${event.corporate.marketStars}`}>市★{event.corporate.marketStars}</span><span className={`native-dual-score importance-${event.corporate.sectorStars}`}>行★{event.corporate.sectorStars}</span></>:<span className={`native-single-score importance-${priority.stars}`}>★{priority.stars} {importance.label}</span>}</span><span className="native-event-meter" title={priority.label} aria-hidden="true"><i style={{width:`${priority.urgency}%`}}/></span></span>
      </button>;
     })}</div>
     {(remaining>0||groups.some(g=>g.members.length>1))&&<button className="native-more" aria-label={`${day}查看全部${events.length}个事件`} onClick={e=>{e.stopPropagation();onMore(day);}}>{remaining>0?`另有${remaining}组`:`查看${events.length}个节点`}</button>}
    </article>;
   })}
  </div>
 </section>;
}
