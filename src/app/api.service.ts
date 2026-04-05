import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class ApiService {
  private BASE_URL = 'http://localhost:3001/api';

  constructor(private http: HttpClient) {}

  sendRequest(config: any, formFields: any[] = [], files: File[] = []): Observable<any> {
    if (config.bodyType === 'form-data' || config.bodyType === 'binary') {
      const formData = new FormData();
      formData.append('config', JSON.stringify(config));
      
      if (files.length > 0 && config.bodyType === 'binary') {
         formData.append('binary_file', files[0]);
      } else if (config.bodyType === 'form-data') {
         let fieldMetadata = formFields.map((f, index) => {
           if (f.type === 'file') {
             const fileField = 'file_' + index;
             if (f.fileObj) formData.append(fileField, f.fileObj);
             return { ...f, fileKey: fileField, fileObj: undefined };
           }
           return f;
         });
         formData.append('body', JSON.stringify(fieldMetadata));
      }

      return this.http.post(`${this.BASE_URL}/request/send`, formData);
    } else {
      return this.http.post(`${this.BASE_URL}/request/send`, config);
    }
  }

  shareRequest(requestConfig: any, responseSnapshot: any): Observable<any> {
    // Before sharing, ensure binary files/objects are stripped from requestConfig
    const cleanConfig = JSON.parse(JSON.stringify(requestConfig)); // simple deep clone (won't copy binary File objects)
    return this.http.post(`${this.BASE_URL}/share`, { requestConfig: cleanConfig, responseSnapshot });
  }

  getSharedRequest(id: string): Observable<any> {
    return this.http.get(`${this.BASE_URL}/share/${id}`);
  }
}
