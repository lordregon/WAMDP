import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PortalSessionService } from '../../services/portal-session.service';
import { SchoolEntity } from '../models/school.model';
import { SchoolManagementService } from '../services/school-management.service';
import { SchoolEditComponent } from './school-edit.component';

describe('SchoolEditComponent (#54)', () => {
  let fixture: ComponentFixture<SchoolEditComponent>;
  let component: SchoolEditComponent;
  let mockService: any;
  let router: Router;
  let session: PortalSessionService;

  const school: SchoolEntity = {
    id: 'school-1',
    name: 'Polytechnic Institute',
    allowedDomains: 'polytechnic.edu,students.polytechnic.edu',
    domains: ['polytechnic.edu', 'students.polytechnic.edu'],
    status: 'active',
    settings: { maxUsers: 500 },
    createdAt: '2026-10-18T10:00:00.000Z',
    updatedAt: '2026-10-19T10:00:00.000Z'
  };

  const setup = async (routeId: string | null) => {
    localStorage.clear();
    mockService = {
      getSchoolById: vi.fn().mockReturnValue(of(school)),
      createSchool: vi.fn().mockReturnValue(of({ ...school, id: 'school-new' })),
      updateSchool: vi.fn().mockReturnValue(of(school)),
      deactivateSchool: vi.fn().mockReturnValue(of({ ...school, status: 'deactivated' })),
      reactivateSchool: vi.fn().mockReturnValue(of({ ...school, status: 'active' })),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };

    await TestBed.configureTestingModule({
      imports: [SchoolEditComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: SchoolManagementService, useValue: mockService },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap(routeId ? { id: routeId } : {}) } }
        }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);

    fixture = TestBed.createComponent(SchoolEditComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const platformAdmin = () =>
    session.setUser({
      id: 'pa-1',
      email: 'admin@wamdp.platform',
      fullName: 'Platform Admin',
      status: 'ACTIVE',
      role: 'PLATFORM_ADMIN',
      permissions: ['schools:read', 'schools:create', 'schools:update', 'schools:delete'],
      schoolIds: [],
      isPlatformAdmin: true,
      assignments: []
    });

  describe('create mode', () => {
    beforeEach(async () => {
      await setup(null);
    });

    it('starts empty, in create mode, and does not load anything', () => {
      expect(component.isEditMode()).toBe(false);
      expect(component.schoolId()).toBeNull();
      expect(mockService.getSchoolById).not.toHaveBeenCalled();
      expect(component.form.controls.name.value).toBe('');
    });

    it('refuses an empty name with a clear message', () => {
      component.submit();

      expect(mockService.createSchool).not.toHaveBeenCalled();
      expect(component.form.controls.name.touched).toBe(true);
      expect(component.fieldError('name')).toBe('The school name is required.');
      expect(component.submitError()).toContain('invalid');
    });

    it('refuses a malformed domain and names it', () => {
      component.form.patchValue({ name: 'New School', allowedDomains: 'not-a-domain, ok.edu' });
      component.submit();

      expect(mockService.createSchool).not.toHaveBeenCalled();
      expect(component.fieldError('allowedDomains')).toContain('not-a-domain');
    });

    it('refuses a user limit below 1 and an invalid contact email', () => {
      component.form.patchValue({ name: 'New School', maxUsers: '0', contactEmail: 'not-an-email' });
      component.submit();

      expect(mockService.createSchool).not.toHaveBeenCalled();
      expect(component.fieldError('maxUsers')).toContain('at least 1');
      expect(component.fieldError('contactEmail')).toContain('valid email');
    });

    it('offers the capabilities as checkboxes, not a JSON field', () => {
      expect(component.featureOptions.map((feature) => feature.key)).toEqual(['rag', 'offline', 'images']);
      expect(component.form.controls.features.getRawValue()).toEqual({ rag: false, offline: false, images: false });
      // No raw JSON control is exposed any more.
      expect((component.form.controls as Record<string, unknown>)['settingsJson']).toBeUndefined();
    });

    it('creates the school with trimmed, deduplicated domains and the ticked capabilities', () => {
      platformAdmin();
      component.form.patchValue({
        name: '  New School  ',
        allowedDomains: 'New.edu, new.edu , other.edu',
        maxUsers: '100',
        contactEmail: 'admin@new.edu',
        features: { rag: true, offline: false, images: true }
      });

      component.submit();

      expect(mockService.createSchool).toHaveBeenCalledWith({
        name: 'New School',
        allowedDomains: 'new.edu,other.edu',
        settings: { maxUsers: 100, contactEmail: 'admin@new.edu', features: ['rag', 'images'] }
      });
      expect(router.navigate).toHaveBeenCalledWith(['/admin/schools']);
    });

    it('leaves the optional settings out of the payload when nothing was filled', () => {
      component.form.patchValue({ name: 'Plain School' });

      component.submit();

      expect(mockService.createSchool).toHaveBeenCalledWith({
        name: 'Plain School',
        allowedDomains: '',
        settings: {}
      });
    });

    it('shows the backend message when the API refuses the name (409)', () => {
      component.form.patchValue({ name: 'Taken School' });
      mockService.createSchool.mockReturnValueOnce(throwError(() => ({ status: 409 })));
      mockService.extractErrorMessage.mockReturnValueOnce("School with name 'Taken School' already exists");

      component.submit();

      expect(component.submitError()).toBe("School with name 'Taken School' already exists");
      expect(router.navigate).not.toHaveBeenCalled();
      expect(component.isSaving()).toBe(false);
    });
  });

  describe('edit mode', () => {
    beforeEach(async () => {
      await setup('school-1');
    });

    it('loads the school and prefills the typed settings controls', () => {
      expect(component.isEditMode()).toBe(true);
      expect(mockService.getSchoolById).toHaveBeenCalledWith('school-1');
      expect(component.form.controls.name.value).toBe('Polytechnic Institute');
      expect(component.form.controls.allowedDomains.value).toBe('polytechnic.edu, students.polytechnic.edu');
      expect(component.form.controls.maxUsers.value).toBe('500');
      expect(component.form.controls.contactEmail.value).toBe('');
      expect(component.form.controls.features.getRawValue()).toEqual({ rag: false, offline: false, images: false });
      expect(component.isLoading()).toBe(false);
    });

    it('keeps the settings keys it does not edit, and says so', () => {
      mockService.getSchoolById.mockReturnValueOnce(
        of({ ...school, settings: { maxUsers: 500, theme: 'dark', features: ['rag'] } })
      );

      component.loadSchool('school-1');
      fixture.detectChanges();

      expect(component.preservedKeys()).toEqual(['theme']);
      expect(component.form.controls.features.getRawValue().rag).toBe(true);

      // Change one of the edited settings; the keys the form does not understand travel back untouched.
      component.form.patchValue({ name: 'Renamed Institute', maxUsers: '750' });
      component.submit();

      expect(mockService.updateSchool).toHaveBeenCalledWith(
        'school-1',
        expect.objectContaining({
          settings: { theme: 'dark', maxUsers: 750, features: ['rag'] }
        })
      );
    });

    it('saves through PATCH and refreshes the list', () => {
      component.form.patchValue({ name: 'Renamed Institute', allowedDomains: 'polytechnic.edu' });

      component.submit();

      expect(mockService.updateSchool).toHaveBeenCalledWith('school-1', {
        name: 'Renamed Institute',
        allowedDomains: 'polytechnic.edu',
        // Settings were prefilled from the API and not touched: they are left out of the PATCH, so the API
        // keeps them and the audit trail does not report a settings change that did not happen.
        settings: undefined
      });
      expect(router.navigate).toHaveBeenCalledWith(['/admin/schools']);
    });

    it('sends the settings when one of the controls was changed', () => {
      component.form.patchValue({ name: 'Renamed Institute', maxUsers: '750' });

      component.submit();

      expect(mockService.updateSchool).toHaveBeenCalledWith(
        'school-1',
        expect.objectContaining({ settings: { maxUsers: 750 } })
      );
    });

    it('shows the backend message when a domain belongs to another school (409)', () => {
      mockService.updateSchool.mockReturnValueOnce(throwError(() => ({ status: 409 })));
      mockService.extractErrorMessage.mockReturnValueOnce('Domain demo-a.edu is already used by another school');

      component.submit();

      expect(component.submitError()).toBe('Domain demo-a.edu is already used by another school');
    });

    it('deactivates and reactivates with a confirmation, updating the status in place', () => {
      component.openStatusModal('deactivate');
      expect(component.modalAction()).toBe('deactivate');

      component.confirmStatusChange();
      expect(mockService.deactivateSchool).toHaveBeenCalledWith('school-1');
      expect(component.isDeactivated()).toBe(true);
      expect(component.modalAction()).toBeNull();

      component.openStatusModal('reactivate');
      component.confirmStatusChange();
      expect(mockService.reactivateSchool).toHaveBeenCalledWith('school-1');
      expect(component.isDeactivated()).toBe(false);
    });
  });

  describe('permissions', () => {
    it('shows the status actions to a platform admin only', async () => {
      await setup('school-1');
      platformAdmin();
      fixture.detectChanges();
      expect(component.canChangeStatus()).toBe(true);

      session.setUser({
        id: 'sa-1',
        email: 'admin@demo-a.edu',
        fullName: 'School Admin',
        status: 'ACTIVE',
        role: 'SCHOOL_ADMIN',
        permissions: ['schools:read', 'schools:update'],
        schoolIds: ['school-1'],
        isPlatformAdmin: false,
        assignments: []
      });
      fixture.detectChanges();

      expect(component.canChangeStatus()).toBe(false);
      expect(component.canCreate()).toBe(false);
    });
  });
});
