import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeService } from '../../../core/services/theme.service';
import { ThemeToggleComponent } from './theme-toggle.component';

describe('ThemeToggleComponent', () => {
  let fixture: ComponentFixture<ThemeToggleComponent>;
  let themeService: ThemeService;

  beforeEach(async () => {
    localStorage.removeItem('theme');
    document.documentElement.classList.remove('dark');

    await TestBed.configureTestingModule({
      imports: [ThemeToggleComponent],
    }).compileComponents();

    themeService = TestBed.inject(ThemeService);
    themeService.setTheme('light');
    fixture = TestBed.createComponent(ThemeToggleComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem('theme');
    document.documentElement.classList.remove('dark');
  });

  it('should render an accessible switch and toggle theme on click', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const switchBtn = compiled.querySelector('[role="switch"]') as HTMLButtonElement;

    expect(switchBtn).toBeTruthy();
    expect(switchBtn.getAttribute('aria-checked')).toBe('false');

    switchBtn.click();
    fixture.detectChanges();

    expect(themeService.isDark()).toBeTrue();
    expect(switchBtn.getAttribute('aria-checked')).toBe('true');
  });
});
