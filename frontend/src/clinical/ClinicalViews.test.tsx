import {render,screen,fireEvent} from '@testing-library/react';
import {test,expect,vi,afterEach} from 'vitest';
import {cleanup} from '@testing-library/react';
import {ScanStudioView} from './ScanStudioView';
import {HealthReportView} from './HealthReportView';
import type {ClinicalContext} from './types';
afterEach(cleanup);

test('scan workspace requires an uploaded photo and supports symptom toggles and context presets',()=>{
 render(<ScanStudioView analyze={vi.fn()} onNavigate={vi.fn()} onScanComplete={vi.fn()}/>);
 expect(screen.getByRole('button',{name:'Evaluate Skin Lesion'})).toBeDisabled();
 fireEvent.click(screen.getByRole('button',{name:'Melanoma'}));
 expect(screen.getByLabelText('Lesion Label')).toHaveValue('Posterior Back Pigmented Lesion');
 fireEvent.click(screen.getByRole('button',{name:'Mild itching'}));
 expect(screen.getByRole('button',{name:/Mild itching/})).toHaveAttribute('aria-pressed','true');
 expect(screen.queryByText('92%')).not.toBeInTheDocument();
});
test('report uses the selected private record and patient rather than sample values',()=>{
 const context:ClinicalContext={profile:{display_name:'Test Patient',user_id:'patient-id'},cases:[{id:'case-a',title:'Forearm record',body_area:'Forearm'}],scans:[{id:'scan-a',case_id:'case-a',created_at:'2026-11-25T10:00:00Z',notes:'Patient note',images:[{url:'/photo.jpg',path:'private/photo',captured_at:'2026-11-25T10:00:00Z'}],report:{summary:'Saved observation',notice:'Clinician review required.'}}]};
 const print=vi.fn();render(<HealthReportView context={context} selectedId="scan-a" onSelect={vi.fn()} onNavigate={vi.fn()} onPrint={print}/>);
 expect(screen.getByText('Test Patient')).toBeInTheDocument();
 expect(screen.getByText('Patient note')).toBeInTheDocument();
 expect(screen.getByText(/Engine: Photo record only/)).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button',{name:'Print / Save PDF'}));expect(print).toHaveBeenCalledOnce();
 expect(screen.queryByText('Allison Capshaw')).not.toBeInTheDocument();
});
