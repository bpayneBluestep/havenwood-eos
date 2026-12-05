// @vitest-environment jsdom
import {afterEach,describe,expect,it,vi} from 'vitest'
import {fireEvent,render,screen} from '@testing-library/react'
import {useState} from 'react'
import {transcribeVoiceDictation} from '../api'
import {insertDictatedText,VoiceDictationInput} from './VoiceDictation'

afterEach(()=>vi.unstubAllGlobals())

function ControlledInput(){
 const [value,setValue]=useState('hello world')
 return <VoiceDictationInput aria-label="Headline" className="input" value={value} onChange={event=>setValue(event.target.value)}/>
}

describe('voice dictation fields',()=>{
 it('inserts dictated text at the saved caret and updates a controlled input',()=>{
  render(<ControlledInput/>);const input=screen.getByRole('textbox',{name:'Headline'}) as HTMLInputElement
  input.focus();input.setSelectionRange(5,5)
  insertDictatedText(input,'spoken words',{kind:'text',start:5,end:5})
  expect(input.value).toBe('hello spoken words world')
  expect(input.selectionStart).toBe('hello spoken words'.length)
 })

 it('inserts dictated text at the caret in a textarea',()=>{
  const textarea=document.createElement('textarea');textarea.value='first last';document.body.append(textarea)
  insertDictatedText(textarea,'middle',{kind:'text',start:5,end:5})
  expect(textarea.value).toBe('first middle last');textarea.remove()
 })

 it('inserts dictated text at a saved selection in a rich editor',()=>{
  const editor=document.createElement('div');editor.contentEditable='true';editor.textContent='hello world';document.body.append(editor)
  const text=editor.firstChild as Text;const range=document.createRange();range.setStart(text,5);range.collapse(true)
  insertDictatedText(editor,'spoken',{kind:'range',range})
  expect(editor.textContent).toBe('hello spoken world');editor.remove()
 })

 it('keeps typed text when microphone support is unavailable',async()=>{
  vi.stubGlobal('navigator',{...navigator,mediaDevices:undefined})
  render(<VoiceDictationInput aria-label="Details" className="textarea" value="Keep this" onChange={()=>undefined}/>)
  fireEvent.click(await screen.findByRole('button',{name:'Start voice dictation for Details'}))
  expect((await screen.findByRole('alert')).textContent).toContain('not supported')
  expect((screen.getByRole('textbox',{name:'Details'}) as HTMLInputElement).value).toBe('Keep this')
 })

 it('shows safe server errors without exposing provider details',async()=>{
  const fetchMock=vi.fn().mockResolvedValue({
   json:async()=>({ok:false,error:'DICTATION_UNAVAILABLE',detail:'Voice dictation is unavailable. Type your text.'}),
   status:503,redirected:false,
  })
  vi.stubGlobal('fetch',fetchMock)
  await expect(transcribeVoiceDictation(new ArrayBuffer(4))).rejects.toThrow('Voice dictation is unavailable. Type your text.')
  expect(fetchMock).toHaveBeenCalledWith('/b/traction?action=voiceDictate',expect.objectContaining({
   method:'POST',credentials:'include',headers:expect.objectContaining({'Content-Type':'audio/pcm;rate=24000;channels=1'}),
  }))
 })
})
