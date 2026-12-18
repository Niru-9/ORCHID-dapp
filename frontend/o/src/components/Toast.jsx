import { Toaster, toast } from 'sonner';

const notifications = {
  info: toast.info,
  success: toast.success,
  warning: toast.warning,
  error: (text, options) => toast.error(text, {duration:8000, ...options}),
  txSuccess: (text, hash) => toast.success(text, {
    duration: 8000,
    description: hash && <a href={'https://stellar.expert/explorer/testnet/tx/'+hash}
      rel="noreferrer" target="_blank">View transaction ↗</a>
  }),
  txError: text => toast.error(text, {duration:10000})
};
export const useToast = () => notifications;

export default function ToastContainer() {
  return <Toaster theme="dark" position="bottom-right" closeButton duration={5000}
    toastOptions={{className:'orchid-toast'}}/>;
}
