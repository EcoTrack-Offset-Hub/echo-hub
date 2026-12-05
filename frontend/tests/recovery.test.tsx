import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PageError from '@/app/error';
import PageLoading from '@/app/loading';

it('offers recovery without leaking internal error details or retrying a purchase',async()=>{
  const retry=vi.fn();render(<PageError error={new Error('PRIVATE_DATABASE_CONNECTION_DETAIL')} retry={retry}/>);
  expect(screen.getByRole('alert')).toHaveTextContent(/check its history before submitting/);
  expect(screen.queryByText(/PRIVATE_DATABASE/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button',{name:'Try again'}));expect(retry).toHaveBeenCalledOnce();
  expect(screen.getByRole('link',{name:'Return to dashboard'})).toHaveAttribute('href','/dashboard');
});
it('announces route loading',()=>{
  render(<PageLoading/>);expect(screen.getByRole('status')).toHaveTextContent('Loading page');
});
