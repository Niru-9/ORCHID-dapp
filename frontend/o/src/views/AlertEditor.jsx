import {Dialog} from '@base-ui/react/dialog';
import {useState} from 'react';
import {ReviewDialog} from '../components/ConfirmModal';

export default function AlertEditor({symbol,quote,onClose,onSave}){
  const [direction,setDirection]=useState('above');
  const [amount,setAmount]=useState('');
  const target=Number(amount);
  const crossed=quote && (direction==='above'?target<=quote.price:target>=quote.price);
  const valid=quote && Number.isFinite(target) && target>0 && !crossed;
  return <ReviewDialog open onClose={onClose} title={symbol+' price alert'}>
    <Dialog.Description>
      {quote?'DIA reference · $'+Number(quote.price.toPrecision(8))+' USD':'Waiting for a fresh DIA price.'}
    </Dialog.Description>
    <form className="target-form" onSubmit={event=>{
      event.preventDefault();
      if(valid) onSave({symbol,direction,target,created:Date.now()});
    }}>
      <label>Notify me when the price
        <select value={direction} onChange={e=>setDirection(e.target.value)}>
          <option value="above">Rises to or above</option>
          <option value="below">Falls to or below</option>
        </select>
      </label>
      <label>Target in USD
        <input required type="number" inputMode="decimal" step="any" min="0" placeholder="0.00"
          value={amount} onChange={e=>setAmount(e.target.value)}/>
      </label>
      {amount && crossed && <p role="status">Choose a target {direction} the current reference.</p>}
      <p>This adds {symbol} to your watchlist. Orchid checks once a minute while the app is visible and alerts you once in this browser. Brief moves between checks can be missed.</p>
      <div className="review-actions">
        <Dialog.Close type="button" className="action-btn">Cancel</Dialog.Close>
        <button type="submit" className="submit-btn" disabled={!valid}>Set alert</button>
      </div>
    </form>
  </ReviewDialog>;
}
