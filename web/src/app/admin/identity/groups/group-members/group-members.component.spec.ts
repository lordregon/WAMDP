import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { PortalSessionService } from '../../services/portal-session.service';
import { UserManagementService } from '../../users/services/user-management.service';
import { GroupEntity, PaginatedGroupMembers } from '../models/group.model';
import { GroupManagementService } from '../services/group-management.service';
import { GroupMembersComponent } from './group-members.component';

describe('GroupMembersComponent (#56)', () => {
  let fixture: ComponentFixture<GroupMembersComponent>;
  let component: GroupMembersComponent;
  let mockGroups: any;
  let mockUsers: any;
  let session: PortalSessionService;
  let paramMap$: BehaviorSubject<ParamMap>;

  const group: GroupEntity = {
    id: 'group-1',
    schoolId: 'school-1',
    schoolName: 'Polytechnic Institute',
    name: 'Class 4-ISI-A',
    type: 'class',
    memberCount: 2,
    createdBy: { id: 'u1', fullName: 'Sara Benali', email: 'sara@school.edu' },
    createdAt: '2026-10-20T10:00:00.000Z',
    updatedAt: '2026-10-21T10:00:00.000Z'
  };

  const members: PaginatedGroupMembers = {
    data: [
      { userId: 'u1', fullName: 'Sara Benali', email: 'sara@school.edu', status: 'ACTIVE', addedAt: '2026-10-20T10:00:00.000Z' },
      { userId: 'u2', fullName: 'Yasmine Haddad', email: 'yasmine@school.edu', status: 'ACTIVE', addedAt: '2026-10-21T10:00:00.000Z' }
    ],
    total: 2,
    page: 1,
    limit: 10,
    totalPages: 1,
    addedLast30Days: 2
  };

  const setup = async (routeId = 'group-1') => {
    localStorage.clear();
    paramMap$ = new BehaviorSubject<ParamMap>(convertToParamMap(routeId ? { id: routeId } : {}));
    mockGroups = {
      getGroup: vi.fn().mockReturnValue(of(group)),
      getMembers: vi.fn().mockReturnValue(of(members)),
      addMembers: vi.fn().mockReturnValue(of({ added: ['u3'], alreadyMembers: [], memberCount: 3 })),
      removeMember: vi.fn().mockReturnValue(of(void 0)),
      extractErrorMessage: vi.fn().mockImplementation((_error, fallback) => fallback ?? 'Error')
    };
    mockUsers = {
      getUsers: vi.fn().mockReturnValue(
        of({
          data: [
            { id: 'u1', email: 'sara@school.edu', fullName: 'Sara Benali', status: 'ACTIVE' },
            { id: 'u3', email: 'nora@school.edu', fullName: 'Nora Member', status: 'ACTIVE' }
          ],
          total: 2,
          page: 1,
          limit: 25,
          totalPages: 1
        })
      )
    };

    await TestBed.configureTestingModule({
      imports: [GroupMembersComponent],
      providers: [
        provideRouter([]),
        PortalSessionService,
        { provide: GroupManagementService, useValue: mockGroups },
        { provide: UserManagementService, useValue: mockUsers },
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: paramMap$.asObservable(),
            get snapshot() {
              return { paramMap: paramMap$.value };
            }
          }
        }
      ]
    }).compileComponents();

    session = TestBed.inject(PortalSessionService);
    fixture = TestBed.createComponent(GroupMembersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  };

  const asManager = () =>
    session.setUser({
      id: 'sa-1',
      email: 'admin@school.edu',
      fullName: 'School Admin',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['groups:read', 'groups:update', 'groups:manage_members', 'users:read'],
      schoolIds: ['school-1'],
      isPlatformAdmin: false,
      assignments: []
    });

  const asReadOnly = () =>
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

  it('loads the group and its roster', async () => {
    await setup();

    expect(mockGroups.getGroup).toHaveBeenCalledWith('group-1');
    expect(component.group()?.createdBy?.fullName).toBe('Sara Benali');
    expect(component.members()).toHaveLength(2);
    expect(component.totalMembers()).toBe(2);
    expect(component.addedLast30Days()).toBe(2);
    expect(component.isLoading()).toBe(false);
  });

  it('searches and pages the roster on the server', async () => {
    await setup();

    component.searchTerm.set('sara');
    component.clearSearch();
    expect(component.searchTerm()).toBe('');

    component.changePageSize(25);
    expect(mockGroups.getMembers).toHaveBeenCalledWith('group-1', expect.objectContaining({ limit: 25, page: 1 }));

    component.goToPage(3);
    expect(component.currentPage()).toBe(1);
  });

  it('opens the add-members picker with the users who are not members yet', async () => {
    await setup();
    asManager();
    fixture.detectChanges();

    expect(component.canPickUsers()).toBe(true);
    component.openPicker();

    expect(component.isPickerOpen()).toBe(true);
    expect(mockUsers.getUsers).toHaveBeenCalledWith(expect.objectContaining({ schoolId: 'school-1' }));
    // Sara (u1) is already a member, so only Nora is offered.
    expect(component.candidates().map((user: { id: string }) => user.id)).toEqual(['u3']);
  });

  it('adds the selected users and reloads the roster', async () => {
    await setup();
    asManager();
    fixture.detectChanges();
    component.openPicker();
    mockGroups.getMembers.mockClear();

    component.toggleUser('u3');
    expect(component.selectedCount()).toBe(1);

    component.addSelected();

    expect(mockGroups.addMembers).toHaveBeenCalledWith('group-1', ['u3']);
    expect(component.isPickerOpen()).toBe(false);
    expect(mockGroups.getMembers).toHaveBeenCalled();
  });

  it('shows the backend message when adding is refused (user outside the school)', async () => {
    await setup();
    asManager();
    fixture.detectChanges();
    component.openPicker();
    component.toggleUser('u3');
    mockGroups.addMembers.mockReturnValueOnce(throwError(() => ({ status: 400 })));
    mockGroups.extractErrorMessage.mockReturnValueOnce("These users are not in the group's school: u3");

    component.addSelected();

    expect(component.pickerError()).toBe("These users are not in the group's school: u3");
    expect(component.isPickerOpen()).toBe(true);
  });

  it('removes a member after the confirmation', async () => {
    await setup();
    asManager();
    fixture.detectChanges();
    mockGroups.getMembers.mockClear();

    component.openRemoveModal(component.members()[1]);
    expect(component.memberToRemove()?.userId).toBe('u2');

    component.confirmRemove();

    expect(mockGroups.removeMember).toHaveBeenCalledWith('group-1', 'u2');
    expect(component.memberToRemove()).toBeNull();
    expect(mockGroups.getMembers).toHaveBeenCalled();
  });

  it('hides the roster actions from a read-only role', async () => {
    await setup();
    asReadOnly();
    fixture.detectChanges();

    expect(component.canManageMembers()).toBe(false);
    expect(component.canPickUsers()).toBe(false);
  });

  it('requests candidates with excludeGroupId, enforces per-school permissions, clamps past-end pages, and handles paramMap switches', async () => {
    await setup();
    asManager();
    fixture.detectChanges();

    component.openPicker();
    expect(mockUsers.getUsers).toHaveBeenCalledWith(
      expect.objectContaining({ schoolId: 'school-1', excludeGroupId: 'group-1' })
    );

    session.setUser({
      id: 'multi-sa',
      email: 'multi@school.edu',
      fullName: 'Multi SA',
      status: 'ACTIVE',
      role: 'SCHOOL_ADMIN',
      permissions: ['groups:read', 'groups:update', 'groups:manage_members', 'users:read'],
      schoolIds: ['school-1', 'school-2'],
      schools: [
        { id: 'school-1', name: 'School 1', status: 'active' },
        { id: 'school-2', name: 'School 2', status: 'active' }
      ],
      isPlatformAdmin: false,
      assignments: [
        {
          role: 'CONTENT_MANAGER',
          scope: 'school',
          schoolId: 'school-1',
          schoolName: 'School 1',
          groupId: null,
          permissions: ['groups:read']
        },
        {
          role: 'SCHOOL_ADMIN',
          scope: 'school',
          schoolId: 'school-2',
          schoolName: 'School 2',
          groupId: null,
          permissions: ['groups:read', 'groups:update', 'groups:manage_members', 'users:read']
        }
      ]
    });
    fixture.detectChanges();
    expect(component.canManageMembers()).toBe(false);
    expect(component.canEdit()).toBe(false);
    expect(component.canPickUsers()).toBe(false);

    mockGroups.getMembers.mockClear();
    mockGroups.getMembers
      .mockReturnValueOnce(of({ data: [], total: 15, page: 4, limit: 10, totalPages: 2, addedLast30Days: 0 }))
      .mockReturnValueOnce(of({ data: members.data, total: 15, page: 2, limit: 10, totalPages: 2, addedLast30Days: 0 }));
    component.currentPage.set(4);
    component.loadMembers();
    expect(component.currentPage()).toBe(2);
    expect(mockGroups.getMembers).toHaveBeenCalledTimes(2);

    mockGroups.getGroup.mockReturnValueOnce(of({ ...group, id: 'group-2', schoolId: 'school-2', name: 'Class S2' }));
    paramMap$.next(convertToParamMap({ id: 'group-2' }));
    fixture.detectChanges();
    expect(component.groupId()).toBe('group-2');
    expect(component.canManageMembers()).toBe(true);
    expect(component.isPickerOpen()).toBe(false);
  });

  it('clears candidate search when reopening the user picker', () => {
    component.candidateSearch.set('stale query');
    component.openPicker();
    expect(component.isPickerOpen()).toBe(true);
    expect(component.candidateSearch()).toBe('');
  });
});
