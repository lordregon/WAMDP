import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PortalSessionService } from '../../services/portal-session.service';
import { UserManagementService } from '../../users/services/user-management.service';
import { GroupEntity, PaginatedGroups } from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';
import { GroupListComponent } from './group-list.component';

describe('GroupListComponent (#54)', () => {
  let fixture: ComponentFixture<GroupListComponent>;
  let component: GroupListComponent;
  let mockGroups: any;
  let session: PortalSessionService;

  const groups: GroupEntity[] = [
    {
      id: 'group-1',
      schoolId: 'school-1',
      schoolName: 'Polytechnic Institute',
      name: 'Class 4-ISI-A',
      type: 'class',
      memberCount: 32,
      createdBy: { id: 'u1', fullName: 'Sara Benali', email: 'sara@school.edu' },
      createdAt: '2026-10-20T10:00:00.000Z',
      updatedAt: '2026-10-21T10:00:00.000Z'
    },
    {
      id: 'group-2',
      schoolId: 'school-1',
      schoolName: 'Polytechnic Institute',
      name: 'Physics Department',
      type: 'department',
      memberCount: 8,
      createdBy: null,
      createdAt: '2026-10-19T10:00:00.000Z',
      updatedAt: '2026-10-19T10:00:00.000Z'
    }
  ];

  const paginated: PaginatedGroups = { data: groups, total: 2, page: 1, limit: 10, totalPages: 1 };

  const setup = async () => {
    localStorage.clear();
    mockGroups = {
      getGroups: vi.fn().mockReturnValue(of(paginated)),
      deleteGroup: vi.fn().mockReturnValue(of(void 0)),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };
    const mockUsers = { getSchools: vi.fn().mockReturnValue(of([{ id: 'school-1', name: 'Polytechnic Institute' }])) };

    await TestBed.configureTestingModule({
      imports: [GroupListComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: GroupManagementService, useValue: mockGroups },
        { provide: UserManagementService, useValue: mockUsers }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    fixture = TestBed.createComponent(GroupListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const asSchoolAdmin = () =>
    session.setUser({
      id: 'sa-1',
      email: 'admin@school.edu',
      fullName: 'School Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['groups:read', 'groups:create', 'groups:update', 'groups:delete', 'groups:manage_members', 'users:read'],
      schoolIds: ['school-1'],
      isPlatformAdmin: false,
      assignments: []
    });

  const asContentManager = () =>
    session.setUser({
      id: 'cm-1',
      email: 'manager@school.edu',
      fullName: 'Content Manager',
      status: 'ACTIVE',
      role: 'CONTENT_MANAGER',
      permissions: ['groups:read'],
      schoolIds: ['school-1'],
      isPlatformAdmin: false,
      assignments: []
    });

  it('lists the groups with their creator and member count', async () => {
    await setup();

    expect(component.groups()).toHaveLength(2);
    expect(component.totalGroups()).toBe(2);
    expect(component.totalMembers()).toBe(40);
    expect(component.groups()[0].createdBy?.fullName).toBe('Sara Benali');
    expect(component.groups()[1].createdBy).toBeNull();
  });

  it('filters by type and search, and pages within the boundaries', async () => {
    await setup();

    component.setTypeFilter('department');
    expect(component.selectedType()).toBe('department');
    expect(component.currentPage()).toBe(1);
    expect(mockGroups.getGroups).toHaveBeenCalledWith(expect.objectContaining({ type: 'department', page: 1 }));

    component.searchTerm.set('physics');
    component.clearSearch();
    expect(component.searchTerm()).toBe('');

    component.goToPage(2);
    expect(component.currentPage()).toBe(1);
  });

  it('labels and icons the types it knows', async () => {
    await setup();
    expect(component.typeLabel('class')).toBe('Class');
    expect(component.typeLabel('department')).toBe('Department');
    expect(component.typeIcon('team')).toContain('ti-users-group');
  });

  it('shows every action to a school admin and only read to a content manager', async () => {
    await setup();

    asSchoolAdmin();
    fixture.detectChanges();
    expect(component.canCreate()).toBe(true);
    expect(component.canEdit()).toBe(true);
    expect(component.canDelete()).toBe(true);
    expect(component.canManageMembers()).toBe(true);

    asContentManager();
    fixture.detectChanges();
    expect(component.canCreate()).toBe(false);
    expect(component.canEdit()).toBe(false);
    expect(component.canDelete()).toBe(false);
    expect(component.canManageMembers()).toBe(false);
  });

  it('deletes a group after the confirmation and reloads the list', async () => {
    await setup();
    mockGroups.getGroups.mockClear();
    const event = { stopPropagation: vi.fn() } as unknown as Event;

    component.openDeleteModal(groups[1], event);
    expect(component.groupToDelete()?.id).toBe('group-2');

    component.confirmDelete();

    expect(mockGroups.deleteGroup).toHaveBeenCalledWith('group-2');
    expect(component.groupToDelete()).toBeNull();
    expect(mockGroups.getGroups).toHaveBeenCalled();
  });

  it('keeps overallTotal unfiltered, resets filters in one call, and clamps past-end empty pages', async () => {
    await setup();
    expect(component.overallTotal()).toBe(2);

    mockGroups.getGroups.mockReturnValueOnce(of({ data: [groups[1]], total: 1, page: 1, limit: 10, totalPages: 1 }));
    component.setTypeFilter('department');
    expect(component.totalGroups()).toBe(1);
    expect(component.overallTotal()).toBe(2);

    component.searchTerm.set('phys');
    mockGroups.getGroups.mockClear();
    component.resetFilters();
    expect(component.searchTerm()).toBe('');
    expect(component.selectedType()).toBe('ALL');
    expect(component.selectedSchoolId()).toBe('');
    expect(mockGroups.getGroups).toHaveBeenCalledTimes(1);

    mockGroups.getGroups.mockClear();
    mockGroups.getGroups
      .mockReturnValueOnce(of({ data: [], total: 12, page: 4, limit: 10, totalPages: 2 }))
      .mockReturnValueOnce(of({ data: [groups[0]], total: 12, page: 2, limit: 10, totalPages: 2 }));
    component.currentPage.set(4);
    component.loadGroups();
    expect(component.currentPage()).toBe(2);
    expect(mockGroups.getGroups).toHaveBeenCalledTimes(2);
  });

  it('scopes edit/delete/members actions per school and reacts to activeSchoolId changes', async () => {
    await setup();
    session.setUser({
      id: 'multi-sa',
      email: 'multi@school.edu',
      fullName: 'Multi Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['groups:read', 'groups:create', 'groups:update', 'groups:delete', 'groups:manage_members'],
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
          groupId: null,
          permissions: ['groups:read', 'groups:create', 'groups:update', 'groups:delete', 'groups:manage_members']
        },
        {
          role: 'CONTENT_MANAGER',
          scope: 'school',
          schoolId: 'school-2',
          schoolName: 'School 2',
          groupId: null,
          permissions: ['groups:read']
        }
      ]
    });

    expect(component.canEditGroup('school-1')).toBe(true);
    expect(component.canDeleteGroup('school-1')).toBe(true);
    expect(component.canManageGroupMembers('school-1')).toBe(true);
    expect(component.canEditGroup('school-2')).toBe(false);
    expect(component.canDeleteGroup('school-2')).toBe(false);
    expect(component.canManageGroupMembers('school-2')).toBe(false);

    mockGroups.getGroups.mockClear();
    session.selectSchool('school-2');
    fixture.detectChanges();
    expect(component.selectedSchoolId()).toBe('school-2');
    expect(mockGroups.getGroups).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school-2', page: 1 }));
  });
});
