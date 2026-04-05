import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../api.service';

@Component({
  selector: 'app-workspace',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './workspace.component.html',
  styleUrls: ['./workspace.component.css']
})
export class WorkspaceComponent implements OnInit {
  isReadOnly = false;
  shareId: string | null = null;
  loading = false;
  sharing = false;
  sharedUrl = '';

  methods = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
  bodyTypes = ['none', 'json', 'form-data', 'urlencoded', 'binary'];

  request = {
    method: 'GET',
    url: '',
    bodyType: 'none',
    headers: [{ key: '', value: '' }] as any[],
    body: '',
    formFields: [{ key: '', type: 'text', value: '', fileObj: null as any }] as any[],
    binaryFile: null as any
  };

  activeBuilderTab = 'headers'; // headers, body
  activeResponseTab = 'body'; // body, headers
  
  response: any = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private api: ApiService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit() {
    this.route.paramMap.subscribe(params => {
      this.shareId = params.get('id');
      if (this.shareId) {
        this.isReadOnly = true;
        this.loadSharedRequest(this.shareId);
      }
    });
  }

  loadSharedRequest(id: string) {
    this.loading = true;
    this.api.getSharedRequest(id).subscribe({
      next: (data: any) => {
        this.request.method = data.method;
        this.request.url = data.url;
        this.request.bodyType = data.bodyType;
        
        let hdrs = data.headers;
        if (typeof hdrs === 'string') {
           try { hdrs = JSON.parse(hdrs); } catch(e) {}
        }
        if (hdrs && !Array.isArray(hdrs)) {
           hdrs = Object.keys(hdrs).map(k => ({ key: k, value: hdrs[k] }));
        }
        this.request.headers = Array.isArray(hdrs) && hdrs.length > 0 ? hdrs : [{ key: '', value: '' }];

        if (data.bodyType === 'json' || data.bodyType === 'urlencoded' || data.bodyType === 'none') {
           this.request.body = typeof data.body === 'string' ? data.body : JSON.stringify(data.body, null, 2);
        } else if (data.bodyType === 'form-data') {
           try {
             this.request.formFields = typeof data.body === 'string' ? JSON.parse(data.body) : data.body;
             if (!Array.isArray(this.request.formFields)) this.request.formFields = [{ key: '', type: 'text', value: '' }];
           } catch (e) {
             this.request.formFields = [{ key: '', type: 'text', value: '' }];
           }
        }

        let parsedResp = data.response;
        if (typeof parsedResp === 'string') {
           try { parsedResp = JSON.parse(parsedResp); } catch(e) {}
        }
        
        // Backward compatibility for previously shared links that only stored 'data'
        let hasWrapper = parsedResp && (parsedResp.hasOwnProperty('data') || parsedResp.hasOwnProperty('headers'));

        this.response = {
          status: data.statusCode,
          time: data.responseTime,
          headers: hasWrapper ? (parsedResp.headers || {}) : {},
          data: hasWrapper ? parsedResp.data : parsedResp
        };
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: () => {
        alert('Shared request not found.');
        this.router.navigate(['/']);
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  addHeader() {
    if (this.isReadOnly) return;
    this.request.headers.push({ key: '', value: '' });
  }

  removeHeader(index: number) {
    if (this.isReadOnly) return;
    this.request.headers.splice(index, 1);
  }

  addFormField() {
    if (this.isReadOnly) return;
    this.request.formFields.push({ key: '', type: 'text', value: '' });
  }

  removeFormField(index: number) {
    if (this.isReadOnly) return;
    this.request.formFields.splice(index, 1);
  }

  onFileChange(event: any, field: any) {
    if (event.target.files.length > 0) {
      field.fileObj = event.target.files[0];
    }
  }

  onBinaryFileChange(event: any) {
    if (event.target.files.length > 0) {
      this.request.binaryFile = event.target.files[0];
    }
  }

  sendRequest() {
    if (this.isReadOnly || !this.request.url) return;
    this.loading = true;
    this.response = null;

    const validHeaders = this.request.headers.filter(h => h.key.trim() !== '');
    const headerObj: any = {};
    validHeaders.forEach(h => headerObj[h.key] = h.value);

    let bodyData: any = this.request.body;
    if (this.request.bodyType === 'json') {
       try { if (bodyData) JSON.parse(bodyData); } catch(e) {} // just test
    }

    const config = {
      method: this.request.method,
      url: this.request.url,
      headers: headerObj,
      bodyType: this.request.bodyType,
      body: this.request.bodyType === 'form-data' ? this.request.formFields.filter(f => f.key.trim() !== '') : bodyData
    };

    let files: File[] = [];
    if (this.request.bodyType === 'binary' && this.request.binaryFile) {
      files.push(this.request.binaryFile);
    }

    this.api.sendRequest(config, this.request.formFields, files).subscribe({
      next: (res: any) => {
        this.response = res;
        this.loading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        this.response = {
           status: 0,
           statusText: 'Network / Proxy Error',
           time: 0,
           headers: {},
           data: err.error || err.message
        };
        this.loading = false;
        this.cdr.detectChanges();
      }
    });
  }

  shareRequest() {
    if (!this.response) return;
    this.sharing = true;

    const validHeaders = this.request.headers.filter(h => h.key.trim() !== '');
    const headerObj: any = {};
    validHeaders.forEach(h => headerObj[h.key] = h.value);

    let shareBody = this.request.body;
    if (this.request.bodyType === 'form-data') {
       // Only metadata, clear actual file Objects
       shareBody = this.request.formFields.filter(f => f.key.trim() !== '').map((f: any) => ({
          key: f.key,
          type: f.type,
          value: f.type === 'text' ? f.value : '[File not stored inside share view]'
       })) as any;
    } else if (this.request.bodyType === 'binary') {
       shareBody = '[Binary file not stored in share view]';
    }

    const config = {
      method: this.request.method,
      url: this.request.url,
      headers: headerObj,
      bodyType: this.request.bodyType,
      body: shareBody
    };

    const snap = {
      status: this.response.status,
      time: this.response.time,
      headers: this.response.headers,
      data: this.response.data
    };

    this.api.shareRequest(config, snap).subscribe({
      next: (res: any) => {
        this.sharedUrl = window.location.origin + res.url;
        this.sharing = false;
        this.cdr.detectChanges();
        if (navigator && navigator.clipboard) {
          navigator.clipboard.writeText(this.sharedUrl).catch(e => console.error('Failed to copy', e));
        }
      },
      error: () => {
        alert('Failed to share.');
        this.sharing = false;
        this.cdr.detectChanges();
      }
    });
  }

  get formattedResponseBody() {
    if (!this.response || !this.response.data) return '';
    if (typeof this.response.data === 'string') return this.response.data;
    try {
      return JSON.stringify(this.response.data, null, 2);
    } catch {
      return this.response.data;
    }
  }

  getResponseStatusClass() {
    if (!this.response) return '';
    if (this.response.status >= 200 && this.response.status < 300) return 'success';
    if (this.response.status >= 400) return 'error';
    return 'warning';
  }

  objectKeys(obj: any) {
    if (!obj) return [];
    return Object.keys(obj);
  }
}
