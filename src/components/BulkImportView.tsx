import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Question } from '../types';
import { downloadTextFile } from '../utils/exportDoc';
import { findSimilarQuestions } from '../utils/similarity';

interface ParsedImportRow {
  rowIndex: number;
  valid: boolean;
  error?: string;
  duplicateWarning?: string;
  question?: Omit<Question, 'id' | 'code' | 'createdAt' | 'updatedAt' | 'createdBy'> & {
    code?: string;
  };
  displaySubject: string;
  displayType: string;
  displayStem: string;
}

const SAMPLE_JSON = JSON.stringify(
  [
    {
      type: 'SBA',
      subject: 'Pediatrics',
      topic: 'Neonatology',
      subTopic: 'Neonatal Sepsis & Resuscitation',
      stem: 'A term newborn fails to breathe spontaneously after drying and stimulation at birth, and the heart rate is 76 beats per minute. What is the single most important next resuscitation step?',
      options: [
        'Immediate positive-pressure ventilation (PPV) with room air',
        'Immediate chest compressions at 3:1 ratio',
        'Intravenous adrenaline via umbilical vein',
        'Routine deep endotracheal suctioning',
        'Administer intravenous sodium bicarbonate',
      ],
      answer: 'a',
      keywords: ['NRP', 'neonatal resuscitation', 'PPV', 'bradycardia'],
      facilityIndex: 0.76,
      discriminationIndex: 0.41,
      rho: 0.36,
    },
    {
      type: 'MTF',
      subject: 'Surgery',
      topic: 'Hepatobiliary & GI Surgery',
      subTopic: 'Gallstone Disease & Obstructive Jaundice',
      stem: 'Regarding Courvoisier Law and malignant biliary obstruction:',
      options: [
        'A palpable, non-tender gallbladder in a jaundiced patient suggests periampullary or pancreatic head malignancy',
        'Chronic cholecystitis with stones usually prevents gallbladder distension due to fibrosis',
        'Serum alkaline phosphatase and conjugated bilirubin are characteristically elevated',
        'All patients with gallstones develop a palpable painless gallbladder',
        'Endoscopic ultrasound helps assess local resectability of pancreatic head carcinoma',
      ],
      answer: 'T,T,T,F,T',
      keywords: ['Courvoisier law', 'obstructive jaundice', 'pancreatic head'],
      facilityIndex: 0.62,
      discriminationIndex: 0.45,
      rho: 0.40,
    },
  ],
  null,
  2
);

const SAMPLE_CSV = `type,subject,topic,subTopic,stem,optA,optB,optC,optD,optE,answer,keywords,facilityIndex,discriminationIndex,rho
SBA,Medicine,Cardiology & Pulmonology,Acute Coronary Syndrome & Arrhythmias,"A 56-year-old man presents with irregular narrow-complex tachycardia at 150 bpm and absent P waves. BP is 128/78 mmHg. What is the best initial rate-control agent?","Intravenous beta-blocker (metoprolol)","Immediate unsynchronized defibrillation","Intravenous adenosine 6 mg rapid push","Oral amiodarone loading alone","Intravenous atropine 0.6 mg",a,"atrial fibrillation;rate control;beta-blocker",0.72,0.40,0.35
MTF,Pediatrics,Infectious Diseases & Immunization,Bacterial Meningitis,"Regarding cerebrospinal fluid (CSF) findings in untreated acute bacterial meningitis:","Opening pressure is typically elevated","Predominant neutrophil pleocytosis is characteristic","CSF glucose is markedly reduced relative to serum glucose","CSF protein concentration is typically decreased","Gram stain may rapidly identify the causative organism","T,T,T,F,T","CSF;bacterial meningitis;pleocytosis",0.69,0.44,0.39`;

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

interface BulkImportViewProps {
  onImportComplete: () => void;
}

export const BulkImportView: React.FC<BulkImportViewProps> = ({ onImportComplete }) => {
  const { state, bulkImportQuestions } = useApp();
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [rawInput, setRawInput] = useState('');
  const [importSuccess, setImportSuccess] = useState<string | null>(null);

  const parsedRows: ParsedImportRow[] = useMemo(() => {
    const trimmed = rawInput.trim();
    if (!trimmed) return [];

    const rawObjects: Array<Record<string, unknown>> = [];

    if (format === 'json') {
      try {
        const parsed = JSON.parse(trimmed);
        if (!Array.isArray(parsed)) {
          return [
            {
              rowIndex: 1,
              valid: false,
              error: 'JSON root must be an array of question objects.',
              displaySubject: '—',
              displayType: '—',
              displayStem: 'Invalid JSON root',
            },
          ];
        }
        parsed.forEach((item) => rawObjects.push(item as Record<string, unknown>));
      } catch (err) {
        return [
          {
            rowIndex: 1,
            valid: false,
            error: `JSON syntax error: ${(err as Error).message}`,
            displaySubject: '—',
            displayType: '—',
            displayStem: 'Unable to parse JSON',
          },
        ];
      }
    } else {
      const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
      if (lines.length < 2) {
        return [
          {
            rowIndex: 1,
            valid: false,
            error: 'CSV requires a header row plus at least one data row.',
            displaySubject: '—',
            displayType: '—',
            displayStem: 'Incomplete CSV',
          },
        ];
      }
      const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = cols[idx] ?? '';
        });
        const optList = [obj.opta, obj.optb, obj.optc, obj.optd, obj.opte].filter(
          (v) => v && v.trim().length > 0
        );
        rawObjects.push({
          type: obj.type,
          subject: obj.subject,
          topic: obj.topic,
          subTopic: obj.subtopic,
          stem: obj.stem,
          options: optList,
          answer: obj.answer,
          keywords: obj.keywords
            ? obj.keywords.split(/[;|]/).map((k) => k.trim()).filter(Boolean)
            : [],
          facilityIndex: obj.facilityindex,
          discriminationIndex: obj.discriminationindex,
          rho: obj.rho,
        });
      }
    }

    return rawObjects.map((raw, idx) => {
      const typeStr = String(raw.type ?? 'SBA').trim().toUpperCase();
      const subjStr = String(raw.subject ?? '').trim();
      const topicStr = String(raw.topic ?? '').trim();
      const subTopicStr = String(raw.subTopic ?? '').trim();
      const stemStr = String(raw.stem ?? '').trim();
      const optArr = Array.isArray(raw.options)
        ? raw.options.map((o) => String(o).trim()).filter(Boolean)
        : [];
      const ansStr = String(raw.answer ?? '').trim();

      const qType = state.questionTypes.find(
        (t) => t.code.toUpperCase() === typeStr || t.name.toLowerCase() === typeStr.toLowerCase()
      );
      const subj = state.subjects.find(
        (s) => s.name.toLowerCase() === subjStr.toLowerCase() || s.code.toLowerCase() === subjStr.toLowerCase()
      );

      if (!qType) {
        return {
          rowIndex: idx + 1,
          valid: false,
          error: `Unknown question type "${typeStr}".`,
          displaySubject: subjStr || '—',
          displayType: typeStr,
          displayStem: stemStr || '—',
        };
      }
      if (!subj) {
        return {
          rowIndex: idx + 1,
          valid: false,
          error: `Subject "${subjStr}" not found in taxonomy.`,
          displaySubject: subjStr || '—',
          displayType: qType.code,
          displayStem: stemStr || '—',
        };
      }
      if (stemStr.length < 10) {
        return {
          rowIndex: idx + 1,
          valid: false,
          error: 'Stem must be at least 10 characters.',
          displaySubject: subj.name,
          displayType: qType.code,
          displayStem: stemStr || '—',
        };
      }

      const matchedTopic =
        subj.topics.find((t) => t.name.toLowerCase() === topicStr.toLowerCase()) ??
        subj.topics[0];
      const matchedSubTopic =
        matchedTopic?.subTopics.find((st) => st.name.toLowerCase() === subTopicStr.toLowerCase()) ??
        matchedTopic?.subTopics[0];

      let mappedOptions: Question['options'] = [];
      if (qType.answerMode !== 'text') {
        if (optArr.length < 2) {
          return {
            rowIndex: idx + 1,
            valid: false,
            error: 'At least 2 options are required.',
            displaySubject: subj.name,
            displayType: qType.code,
            displayStem: stemStr,
          };
        }
        if (qType.answerMode === 'single') {
          const letterIndex = ansStr.toLowerCase().charCodeAt(0) - 97;
          const validIdx = letterIndex >= 0 && letterIndex < optArr.length ? letterIndex : -1;
          if (validIdx === -1) {
            return {
              rowIndex: idx + 1,
              valid: false,
              error: `Invalid SBA answer "${ansStr}". Use option letter (a–e).`,
              displaySubject: subj.name,
              displayType: qType.code,
              displayStem: stemStr,
            };
          }
          mappedOptions = optArr.map((txt, oIdx) => ({
            id: `imp-${idx}-${oIdx}-${Date.now().toString(36)}`,
            text: txt,
            isCorrect: oIdx === validIdx,
          }));
        } else {
          const flags = ansStr
            .split(/[\s,;]+/)
            .map((v) => v.trim().toUpperCase())
            .filter(Boolean);
          if (flags.length !== optArr.length) {
            return {
              rowIndex: idx + 1,
              valid: false,
              error: `MTF answer requires ${optArr.length} T/F flags (e.g., T,F,T,T,F).`,
              displaySubject: subj.name,
              displayType: qType.code,
              displayStem: stemStr,
            };
          }
          mappedOptions = optArr.map((txt, oIdx) => ({
            id: `imp-${idx}-${oIdx}-${Date.now().toString(36)}`,
            text: txt,
            isCorrect: flags[oIdx] === 'T' || flags[oIdx] === 'TRUE',
          }));
        }
      }

      const dupes = findSimilarQuestions(stemStr, state.questions, undefined, 0.42);
      const duplicateWarning =
        dupes.length > 0
          ? `Similar to ${dupes[0].question.code} (${Math.round(dupes[0].score * 100)}%)`
          : undefined;

      const kwList = Array.isArray(raw.keywords)
        ? raw.keywords.map((k) => String(k).trim()).filter(Boolean)
        : String(raw.keywords ?? '')
            .split(/[,;]/)
            .map((k) => k.trim())
            .filter(Boolean);

      return {
        rowIndex: idx + 1,
        valid: true,
        duplicateWarning,
        displaySubject: subj.name,
        displayType: qType.code,
        displayStem: stemStr,
        question: {
          typeId: qType.id,
          stem: stemStr,
          options: mappedOptions,
          modelAnswer: qType.answerMode === 'text' ? ansStr : undefined,
          subjectId: subj.id,
          topicId: matchedTopic?.id ?? '',
          subTopicId: matchedSubTopic?.id ?? '',
          keywords: kwList,
          facilityIndex: Number((Number.parseFloat(String(raw.facilityIndex ?? '0.65')) || 0.65).toFixed(2)),
          discriminationIndex: Number(
            (Number.parseFloat(String(raw.discriminationIndex ?? '0.38')) || 0.38).toFixed(2)
          ),
          rho: Number((Number.parseFloat(String(raw.rho ?? '0.35')) || 0.35).toFixed(2)),
          usageHistory: [],
        },
      };
    });
  }, [rawInput, format, state.questionTypes, state.subjects, state.questions]);

  const validQuestions = parsedRows.filter((r) => r.valid && r.question).map((r) => r.question!);
  const invalidCount = parsedRows.filter((r) => !r.valid).length;

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.csv')) {
      setFormat('csv');
    } else if (file.name.toLowerCase().endsWith('.json')) {
      setFormat('json');
    }
    const reader = new FileReader();
    reader.onload = () => {
      setRawInput(String(reader.result ?? ''));
      setImportSuccess(null);
    };
    reader.readAsText(file);
  };

  const handleCommitImport = () => {
    if (validQuestions.length === 0) return;
    const count = bulkImportQuestions(validQuestions);
    setImportSuccess(`Successfully imported ${count} validated question(s) into the Question Bank.`);
    setRawInput('');
  };

  return (
    <div className="space-y-6 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950 tracking-tight">Bulk Question Import</h1>
          <p className="text-sm text-slate-600 mt-1">
            Upload or paste CSV/JSON question batches with automatic taxonomy mapping, duplicate warnings, and pre-save validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => downloadTextFile(SAMPLE_CSV, 'bcps_import_template.csv', 'text/csv;charset=utf-8')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV Template
          </button>
          <button
            onClick={() => downloadTextFile(SAMPLE_JSON, 'bcps_import_template.json', 'application/json')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            JSON Template
          </button>
        </div>
      </div>

      {importSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            {importSuccess}
          </div>
          <button
            onClick={onImportComplete}
            className="text-xs font-semibold text-emerald-800 hover:text-emerald-950 whitespace-nowrap cursor-pointer"
          >
            Open Question Bank
          </button>
        </div>
      )}

      {/* Input Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              onClick={() => setFormat('json')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                format === 'json'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              JSON Format
            </button>
            <button
              onClick={() => setFormat('csv')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                format === 'csv'
                  ? 'bg-white text-slate-950 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              CSV Format
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRawInput(format === 'json' ? SAMPLE_JSON : SAMPLE_CSV);
                setImportSuccess(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-indigo-800 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Load Sample {format.toUpperCase()} Batch
            </button>

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              Upload .{format} File
              <input
                type="file"
                accept=".csv,.json,.txt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>
        </div>

        <textarea
          rows={9}
          value={rawInput}
          onChange={(e) => {
            setRawInput(e.target.value);
            setImportSuccess(null);
          }}
          placeholder={
            format === 'json'
              ? 'Paste JSON array of questions here, or click "Load Sample JSON Batch"...'
              : 'Paste CSV rows with header line here, or click "Load Sample CSV Batch"...'
          }
          className="w-full px-3.5 py-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:bg-white focus:border-indigo-700 leading-relaxed"
        />
      </div>

      {/* Live Preview Table */}
      {parsedRows.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-950">Import Validation Preview</h2>
              <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                {validQuestions.length} valid · {invalidCount} error(s) · {parsedRows.length} total rows
              </p>
            </div>
            <button
              onClick={handleCommitImport}
              disabled={validQuestions.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              Import {validQuestions.length} Valid Question{validQuestions.length === 1 ? '' : 's'}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="px-4 py-3 text-left w-12">#</th>
                  <th className="px-4 py-3 text-left w-28">Status</th>
                  <th className="px-4 py-3 text-left w-24">Type</th>
                  <th className="px-4 py-3 text-left w-32">Subject</th>
                  <th className="px-4 py-3 text-left">Stem Preview & Alerts</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {parsedRows.map((row) => (
                  <tr key={row.rowIndex} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                      {row.rowIndex}
                    </td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">
                      {row.valid ? (
                        <span className="text-emerald-700">Ready</span>
                      ) : (
                        <span className="text-rose-700">Error</span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-slate-800">
                      {row.displayType}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{row.displaySubject}</td>
                    <td className="px-4 py-3 text-slate-800">
                      <p className="line-clamp-2">{row.displayStem}</p>
                      {row.error && (
                        <p className="mt-1 text-rose-700 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          {row.error}
                        </p>
                      )}
                      {row.duplicateWarning && (
                        <p className="mt-1 text-amber-700 font-medium flex items-center gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                          Duplicate check: {row.duplicateWarning}
                        </p>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
