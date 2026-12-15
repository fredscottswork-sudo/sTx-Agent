import type {Metadata} from 'next';
import {DataProvider} from '@/lib/data';
import {Shell} from '@/components/shell';
import {Telemetry} from '@/components/telemetry';
import './globals.css';
export const metadata:Metadata={title:'Aviator Intelligence | STX',description:'Verification-first Aviator intelligence terminal. Exact SHA-512 verification, calibrated survival curves, and auditable decisions.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><DataProvider><Shell>{children}</Shell><Telemetry/></DataProvider></body></html>}
