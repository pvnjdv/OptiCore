import React, { useId } from 'react';
import { ArrowUpIcon } from '@heroicons/react/24/outline';
import './Assist.css';

export default function ChatComposer({ value, onChange, onSubmit, disabled, inputRef, placeholder = 'Write a message…', className = '' }) {
  const id = useId();
  return <form className={`assist-compose ${className}`} onSubmit={onSubmit}>
    <label className="sr-only" htmlFor={id}>Write a message</label>
    <textarea ref={inputRef} id={id} className="chat-composer-input" value={value}
      onChange={event => onChange(event.target.value)} rows={2} maxLength={2000} required
      placeholder={placeholder} aria-keyshortcuts="Enter Shift+Enter"
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
          event.preventDefault();
          if (!disabled && value.trim()) event.currentTarget.form.requestSubmit();
        }
      }} />
    <button type="submit" className="assist-send" disabled={disabled || !value.trim()} aria-label="Send message">
      <ArrowUpIcon />
    </button>
  </form>;
}
