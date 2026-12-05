import { useState } from 'react';
import { it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Modal } from '@/components/ui/Modal';

it('names the dialog, closes with Escape and restores focus to its trigger',async()=>{
  function Example(){const [open,setOpen]=useState(false);return <><button onClick={()=>setOpen(true)}>View calculation</button><Modal isOpen={open} onClose={()=>setOpen(false)} title="Calculation details"><p>420 kg CO2e</p></Modal></>;}
  const user=userEvent.setup();render(<Example/>);
  const trigger=screen.getByRole('button',{name:'View calculation'});
  await user.click(trigger);
  const dialog=screen.getByRole('dialog',{name:'Calculation details'});
  expect(dialog.contains(document.activeElement)).toBe(true);expect(document.body.style.overflow).toBe('hidden');
  await user.keyboard('{Escape}');
  await waitFor(()=>expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(trigger).toHaveFocus();expect(document.body.style.overflow).not.toBe('hidden');
});
