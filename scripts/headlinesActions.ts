import type { EndpointActionContext, Company } from './endpointCore';
import {permanentHeadlineLayoutFromSave} from './permanentHeadlineOrder';

export function handleHeadlinesAction(context:EndpointActionContext):boolean {
 const {action, IN, companies, myId}=context;
 const {HEADLINE_TYPES, REQ, allowedAssignee, applyPatch, bool, commit, defById, effectiveItemTeams, fail, findEntry, headlineOf, isAdmin, isCompanyItem, listEntries, live, meObj, meetingTarget, mergeItemTeamSelection, nameOfPerson, newEntryFor, newId, nowIso, ok, oneOf, pickCompany, revMatches, stageMeetingActivity, str, teamDefs, teamOfDef, today, validateSourceUrl, visibleHeadlines}=context.services;
 switch(action){
case 'headlines': {
        const c = pickCompany(companies, IN('companyId'));
        if (!c) { fail('NOT_FOUND', 'You are not on any TenK team yet.'); break; }
        const unreadOnly = bool(IN('unreadOnly'));
        const rows = visibleHeadlines(c, unreadOnly);
        ok({ unreadOnly: unreadOnly, rows: rows });
        break;
      }

      case 'saveHeadline': {
        const c = pickCompany(companies, IN('companyId'));
        if (!c) { fail('NOT_FOUND', 'No such team.'); break; }
        const requestedOwner=IN('ownerId')===undefined?undefined:str(IN('ownerId'),'');
        const previousOwnerRow=IN('id')?findEntry(companies,'eosHeadlines','headlineId',str(IN('id'),'')):null;
        if(requestedOwner!==undefined&&(!previousOwnerRow||headlineOf(previousOwnerRow.entry).ownerId!==requestedOwner)&&!allowedAssignee(companies,requestedOwner)){fail('INVALID','Choose a person from a team you can access.');break;}
        const bodyText = str(IN('body'), '').trim();
        const id = str(IN('id'), '');
        if (!bodyText) { fail('INVALID', 'A headline needs a body.'); break; }
        // Created inside a private meeting? Then it lives on the meeting's
        // company and only that meeting's attendees can see it.
        const mt = id ? null : meetingTarget(companies, IN('meetingId'), IN('occurrenceDate'), myId);
        if (mt && mt.error) { fail(mt.error, mt.detail); break; }
        const home: Company = mt ? mt.company : c;
        let entry: any; let target: Company = home; let current: any = null;
        if (id) {
          const hit = findEntry(companies, 'eosHeadlines', 'headlineId', id);
          if (!hit) { fail('NOT_FOUND', 'No such headline.'); break; }
          entry = hit.entry; target = hit.company; current = headlineOf(entry);
          if (!revMatches(current, IN('rev'))) { fail('STALE', 'This headline changed since you loaded it.', { current: current }); break; }
        }

        const privateHeadline = !!mt || !!(current && current.meetingId);
        let assignedTeamIds: string[] | null = null;
        if (privateHeadline && IN('assignedTeamIds') !== undefined) {
          try {
            const previous = current && Array.isArray(current.assignedTeamIds)
              ? effectiveItemTeams(current.assignedTeamIds, target.id)
              : [];
            assignedTeamIds = mergeItemTeamSelection(previous, IN('assignedTeamIds'), companies.map(function (team) {return team.id;}), true);
          } catch (error) { fail('INVALID', String((error as any).message || error)); break; }
        } else if (!privateHeadline) {
          try {
            const previous = current ? effectiveItemTeams(current.assignedTeamIds, target.id) : [];
            if (current && !previous.length && IN('assignedTeamIds') === undefined) throw new Error('Select at least one team for this Headline.');
            assignedTeamIds = IN('assignedTeamIds') === undefined
              ? (current ? previous : [home.id])
              : mergeItemTeamSelection(previous, IN('assignedTeamIds'), companies.map(function (team) {return team.id;}));
            if (!assignedTeamIds.length) throw new Error('Select at least one team for this Headline.');
          } catch (error) { fail('INVALID', String((error as any).message || error)); break; }
        }

        if (!id) {
          entry = newEntryFor(home, 'eosHeadlines');
          entry.fields.headlineId.val(newId('head'));
        }
        const patch: any = { body: bodyText };
        if (assignedTeamIds !== null) patch.assignedTeamIds = assignedTeamIds;
        if(IN('details')!==undefined)patch.details=str(IN('details'),'');
        if(requestedOwner!==undefined){patch.ownerId=requestedOwner;patch.ownerName=requestedOwner?nameOfPerson(requestedOwner):'';}
        if(IN('permanent')!==undefined)patch.permanent=bool(IN('permanent'));
        if(IN('sourceUrl')!==undefined){try{patch.sourceUrl=validateSourceUrl(str(IN('sourceUrl'),''));}catch(error){fail('INVALID',String(error));break;}}
        if(IN('sourceLabel')!==undefined)patch.sourceLabel=str(IN('sourceLabel'),'Open source').slice(0,60);
        if (IN('type') !== undefined || !id) patch.type = oneOf(IN('type'), HEADLINE_TYPES, 'customer');
        const layout = permanentHeadlineLayoutFromSave(current, {
          permanentOrders: IN('permanentOrders'),
          permanentGroups: IN('permanentGroups'),
          permanentOrder: IN('permanentOrder'),
          permanentGroup: IN('permanentGroup'),
        }, c.id);
        if (layout) {
          patch.permanentOrders = layout.permanentOrders;
          patch.permanentGroups = layout.permanentGroups;
          patch.permanentOrder = layout.permanentOrder;
          patch.permanentGroup = layout.permanentGroup;
        }
        if (mt) { patch.meetingId = mt.meetingId; patch.occurrenceDate = mt.occurrenceDate; }
        if (!id) { patch.createdById = myId; patch.createdByName = meObj().name; patch.createdAt = nowIso(); }
        applyPatch(entry, 'eosHeadlines', 'dataJSON', patch);
        if(!id)stageMeetingActivity(home,['headlines'],'Headline added',headlineOf(entry));
        commit();
        ok(headlineOf(entry));
        break;
      }

      case 'headlineCascadeTeams': {
        const targets=isAdmin()?teamDefs().filter(function(d){return !d.archivedAt;}).map(function(d){return teamOfDef(d);}):companies;
        ok({rows:targets.map(function(c){return {id:c.id,name:c.name};}).sort(function(a,b){return a.name.localeCompare(b.name);})});break;
      }
      case 'cascadeHeadline': {
        const hit=findEntry(companies,'eosHeadlines','headlineId',str(IN('id'),''));
        const targetId=str(IN('targetTeamId'),'');
        const targetDefinition=isAdmin()&&targetId?defById(targetId):null;
        const target=targetDefinition&&!targetDefinition.archivedAt?teamOfDef(targetDefinition):(targetId?pickCompany(companies,targetId):null);
        if(!hit||!target){fail('NOT_FOUND','Select a team you can access.');break;}
        if(hit.company.id===target.id){fail('INVALID','Select another team.');break;}
        const source=headlineOf(hit.entry);
        if(!live(source)||!isCompanyItem(source)){fail('FORBIDDEN','Only team headlines can be cascaded.');break;}
        const existing=listEntries(target,'eosHeadlines').map(function(entry){return headlineOf(entry);}).filter(function(head){return live(head)&&head.cascadedFromId===source.id;});
        if(existing.length){ok(existing[0]);break;}
        const entry=newEntryFor(target,'eosHeadlines');entry.fields.headlineId.val(newId('head'));
        applyPatch(entry,'eosHeadlines','dataJSON',{body:source.body,details:str(source.details,''),type:source.type,permanent:!!source.permanent,sourceUrl:source.sourceUrl||'',sourceLabel:source.sourceLabel||'Open source',cascadedFromId:source.id,createdById:myId,createdByName:meObj().name,createdAt:nowIso()});
        commit();ok(headlineOf(entry));break;
      }
      case 'reviewMeetingHeadline': {
        if(!REQ.activityScope){fail('INVALID','Open an active meeting first.');break;}
        const hit=findEntry(companies,'eosHeadlines','headlineId',str(IN('id'),''));
        if(!hit){fail('NOT_FOUND','No such headline.');break;}
        stageMeetingActivity(REQ.activityScope.company,['headlines'],bool(IN('complete'))?'Permanent headline reviewed':'Permanent headline reopened',headlineOf(hit.entry));commit();ok({recorded:true});break;
      }
      case 'markHeadlineRead': {
        // Roll-forward is free: the L10 asks for readDate == null, so an unread
        // headline simply appears again next week. No extra state, no job.
        const ids = IN('ids');
        if (!Array.isArray(ids) || !ids.length) { fail('INVALID', 'ids[] is required.'); break; }
        let n = 0;
        const stamp = today();
        const unread = bool(IN('unread'));
        for (const id of ids) {
          const hit = findEntry(companies, 'eosHeadlines', 'headlineId', str(id, ''));
          if (!hit) continue;
          const item=headlineOf(hit.entry);const changed=!!item.readDate===unread;
          applyPatch(hit.entry,'eosHeadlines','dataJSON',{readDate:unread?null:String(stamp)});
          if(changed)stageMeetingActivity(REQ.activityScope?REQ.activityScope.company:hit.company,['headlines'],unread?'Headline reopened':'Headline reviewed',headlineOf(hit.entry));
          n++;
        }
        commit();
        ok({ marked: n, unread: unread });
        break;
      }

      // ------------------------------------------------- private meetings

      
 default: return false;
 }
 return true;
}
