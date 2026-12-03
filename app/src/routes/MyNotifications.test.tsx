// @vitest-environment jsdom
import {beforeEach,afterEach,it,expect,vi} from 'vitest'
import {render,screen,cleanup,within} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
const state=vi.hoisted(()=>({current:{me:{id:'a'}}}))
const api=vi.hoisted(()=>({get:vi.fn(),save:vi.fn()}))
vi.mock('../state',()=>({useApp:()=>state.current}))
vi.mock('../api',()=>({getMyNotificationPreferences:api.get,saveMyNotificationPreferences:api.save}))
import MyNotifications from './MyNotifications'
const initial={phone:'',assignment:{email:true,text:false},reminders:[{id:'three-days',when:'before',days:3,email:true,text:false}],rev:0,updatedAt:''}
beforeEach(()=>{state.current={me:{id:'a'}};api.get.mockReset().mockResolvedValue(initial);api.save.mockReset().mockImplementation(async(preferences,rev)=>({...preferences,rev:rev+1,updatedAt:'2026-12-03T12:00:00Z'}))})
afterEach(cleanup)
it('loads email defaults and asks for a phone number before text alerts',async()=>{render(<MyNotifications/>);expect((await screen.findByLabelText('Assignment: Email') as HTMLInputElement).checked).toBe(true);expect((screen.getByLabelText('Assignment: Text') as HTMLInputElement).disabled).toBe(true);expect((screen.getByLabelText('Days') as HTMLInputElement).value).toBe('3');expect(screen.getByText(/Due date reminders run each day/)).toBeTruthy()})
it('saves reminder changes to the account',async()=>{const user=userEvent.setup();render(<MyNotifications/>);const rule=await screen.findByRole('group',{name:'Reminder 1'});await user.selectOptions(within(rule).getByLabelText('When'),'on');expect(within(rule).queryByLabelText('Days')).toBeNull();await user.click(screen.getByRole('button',{name:'Save notification settings'}));expect(api.save).toHaveBeenCalledWith({phone:'',assignment:initial.assignment,reminders:[{...initial.reminders[0],when:'on',days:0}]},0)})
it('enables text alerts after the user enters a valid US phone number',async()=>{const user=userEvent.setup();render(<MyNotifications/>);await screen.findByLabelText('Your US phone number');const phone=screen.getByLabelText('Your US phone number');await user.type(phone,'8015551212');const assignmentText=screen.getByLabelText('Assignment: Text') as HTMLInputElement;expect(assignmentText.disabled).toBe(false);await user.click(assignmentText);await user.click(screen.getByRole('button',{name:'Save notification settings'}));expect(api.save).toHaveBeenCalledWith({phone:'8015551212',assignment:{email:true,text:true},reminders:initial.reminders},0)})
