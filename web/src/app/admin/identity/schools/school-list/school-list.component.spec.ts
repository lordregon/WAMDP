import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PortalSessionService } from '../../services/portal-session.service';
import { PaginatedSchools, SchoolEntity } from '../models/school.model';
import { SchoolManagementService } from '../services/school-management.service';
import { SchoolListComponent } from './school-list.component';

describe('SchoolListComponent (#53)', () => {
  let component: SchoolListComponent;
  let fixture: ComponentFixture<SchoolListComponent>;
  let mockSchoolService: any;
  let session: PortalSessionService;

  const schools: SchoolEntity[] = [
    {
      id: 'school-1',
      name: 'Polytechnic Institute',
      allowedDomains: 'polytechnic.edu,eng.polytechnic.edu,cs.polytechnic.edu,arts.polytechnic.edu',
      domains: ['polytechnic.edu', 'eng.polytechnic.edu', 'cs.polytechnic.edu', 'arts.polytechnic.edu'],
      status: 'active',
      settings: null,
      createdAt: '2026-10-18T10:00:00.000Z',
      updatedAt: '2026-10-18T10:00:00.000Z'
    },
    {
      id: 'school-2',
      name: 'Closed College',
      allowedDomains: '',
      domains: [],
      status: 'deactivated',
      settings: null,
      createdAt: '2026-10-19T10:00:00.000Z',
      updatedAt: '2026-10-19T10:00:00.000Z'
    }
  ];

  const paginated: PaginatedSchools = { data: schools, total: 2, page: 1, limit: 10, totalPages: 1 };

  beforeEach(async () => {
    localStorage.clear();

    mockSchoolService = {
      getSchools: vi.fn().mockImplementation((filters) => {
        if (filters?.status === 'active' && filters?.limit === 1) {
          return of({ data: [], total: 7, page: 1, limit: 1, totalPages: 7 });
        }
        if (filters?.status === 'deactivated' && filters?.limit === 1) {
          return of({ data: [], total: 2, page: 1, limit: 1, totalPages: 2 });
        }
        return of(paginated);
      }),
      deactivateSchool: vi.fn().mockReturnValue(of({ ...schools[0], status: 'deactivated' })),
      reactivateSchool: vi.fn().mockReturnValue(of({ ...schools[1], status: 'active' })),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };

    await TestBed.configureTestingModule({
      imports: [SchoolListComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: SchoolManagementService, useValue: mockSchoolService }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    fixture = TestBed.createComponent(SchoolListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('loads the list and the counters on init', () => {
    expect(component.schools().length).toBe(2);
    expect(component.totalSchools()).toBe(2);
    expect(component.activeCount()).toBe(7);
    expect(component.deactivatedCount()).toBe(2);
  });

  it('filters by status and resets to the first page', () => {
    component.setStatusFilter('deactivated');
    expect(component.selectedStatus()).toBe('deactivated');
    expect(component.currentPage()).toBe(1);
    expect(mockSchoolService.getSchools).toHaveBeenCalledWith(
      expect.objectContaining({ status: 'deactivated', page: 1 })
    );
  });

  it('clears the search and reloads', () => {
    component.searchTerm.set('poly');
    component.clearSearch();
    expect(component.searchTerm()).toBe('');
    expect(mockSchoolService.getSchools).toHaveBeenCalled();
  });

  it('keeps pagination inside the boundaries', () => {
    component.goToPage(2);
    expect(component.currentPage()).toBe(1);
    component.goToPage(0);
    expect(component.currentPage()).toBe(1);
  });

  it('shows at most three domain chips and counts the rest', () => {
    expect(component.visibleDomains(schools[0])).toEqual([
      'polytechnic.edu',
      'eng.polytechnic.edu',
      'cs.polytechnic.edu'
    ]);
    expect(component.hiddenDomainCount(schools[0])).toBe(1);
    expect(component.visibleDomains(schools[1])).toEqual([]);
    expect(component.hiddenDomainCount(schools[1])).toBe(0);
  });

  it('marks a deactivated school and colours the badge accordingly', () => {
    expect(component.isDeactivated(schools[0])).toBe(false);
    expect(component.isDeactivated(schools[1])).toBe(true);
    expect(component.getStatusBadgeClass('active')).toBe('bg-success');
    expect(component.getStatusBadgeClass('deactivated')).toBe('bg-danger');
  });

  it('hides the platform-only actions from a school admin, and shows them to a platform admin', () => {
    // No signed-in profile and no stored admin type: the session fallback treats it as a platform admin.
    expect(component.canChangeStatus()).toBe(true);

    session.setUser({
      id: 'school-admin',
      email: 'admin@school.edu',
      fullName: 'School Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['schools:read', 'schools:update', 'users:read'],
      schoolIds: ['school-1'],
      schools: [{ id: 'school-1', name: 'Polytechnic Institute', status: 'active' }],
      isPlatformAdmin: false,
      assignments: [
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-1',
          schoolName: 'Polytechnic Institute',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['schools:read', 'schools:update', 'users:read']
        }
      ]
    });

    expect(component.canChangeStatus()).toBe(false);
    expect(component.scopedSchoolName()).toBe('Polytechnic Institute');
  });

  it('deactivates a school and updates the row in place', () => {
    const event = { stopPropagation: vi.fn() } as unknown as Event;
    component.openDeactivateModal(schools[0], event);
    expect(component.modalAction()).toBe('deactivate');

    component.confirmModalAction();

    expect(mockSchoolService.deactivateSchool).toHaveBeenCalledWith('school-1');
    expect(component.schools().find((s) => s.id === 'school-1')?.status).toBe('deactivated');
    expect(component.modalAction()).toBeNull();
  });

  it('reactivates a school and updates the row in place', () => {
    const event = { stopPropagation: vi.fn() } as unknown as Event;
    component.openReactivateModal(schools[1], event);
    expect(component.modalAction()).toBe('reactivate');

    component.confirmModalAction();

    expect(mockSchoolService.reactivateSchool).toHaveBeenCalledWith('school-2');
    expect(component.schools().find((s) => s.id === 'school-2')?.status).toBe('active');
    expect(component.modalAction()).toBeNull();
  });

  it('keeps overallTotal unaffected by search/status filters and resets filters in one call', () => {
    expect(component.overallTotal()).toBe(9);
    mockSchoolService.getSchools.mockClear();

    mockSchoolService.getSchools.mockReturnValueOnce(of({ data: [schools[0]], total: 1, page: 1, limit: 10, totalPages: 1 }));
    component.setStatusFilter('active');
    expect(component.totalSchools()).toBe(1);
    expect(component.overallTotal()).toBe(9);

    component.searchTerm.set('poly');
    mockSchoolService.getSchools.mockClear();
    component.resetFilters();
    expect(component.searchTerm()).toBe('');
    expect(component.selectedStatus()).toBe('ALL');
    expect(mockSchoolService.getSchools).toHaveBeenCalledTimes(1);
  });

  it('clamps past-end empty pages and reloads without looping', () => {
    mockSchoolService.getSchools.mockClear();
    mockSchoolService.getSchools
      .mockReturnValueOnce(of({ data: [], total: 12, page: 5, limit: 10, totalPages: 2 }))
      .mockReturnValueOnce(of({ data: [schools[0]], total: 12, page: 2, limit: 10, totalPages: 2 }));

    component.currentPage.set(5);
    component.loadSchools();

    expect(component.currentPage()).toBe(2);
    expect(mockSchoolService.getSchools).toHaveBeenCalledTimes(2);
  });

  it('shows multi-school summary badge instead of active school only', () => {
    session.setUser({
      id: 'multi-admin',
      email: 'multi@school.edu',
      fullName: 'Multi Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['schools:read'],
      schoolIds: ['school-1', 'school-2'],
      schools: [
        { id: 'school-1', name: 'School 1', status: 'active' },
        { id: 'school-2', name: 'School 2', status: 'active' }
      ],
      isPlatformAdmin: false,
      assignments: []
    });

    expect(component.scopedSchoolName()).toBe('All assigned schools (2)');
  });

  it('scopes edit and create actions per school for multi-school admins', () => {
    session.setUser({
      id: 'multi-admin',
      email: 'multi@school.edu',
      fullName: 'Multi Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['schools:read', 'schools:update'],
      schoolIds: ['school-1', 'school-2'],
      schools: [
        { id: 'school-1', name: 'School 1', status: 'active' },
        { id: 'school-2', name: 'School 2', status: 'active' }
      ],
      isPlatformAdmin: false,
      assignments: [
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-1',
          schoolName: 'School 1',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['schools:read', 'schools:update']
        },
        {
          role: 'VIEWER',
          scope: 'school',
          schoolId: 'school-2',
          schoolName: 'School 2',
          schoolStatus: 'active',
          groupId: null,
          permissions: ['schools:read']
        }
      ]
    });

    expect(component.canCreate()).toBe(false);
    expect(component.canEditSchool('school-1')).toBe(true);
    expect(component.canEditSchool('school-2')).toBe(false);
  });
});
