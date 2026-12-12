import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ThemeService } from '../../../core/services/theme.service';
import { AccentPickerComponent } from './accent-picker.component';

describe('AccentPickerComponent', () => {
  let fixture: ComponentFixture<AccentPickerComponent>;
  let themeService: ThemeService;

  beforeEach(async () => {
    localStorage.removeItem('accent_theme');
    localStorage.removeItem('accent_custom_hex');
    document.documentElement.removeAttribute('data-accent');

    await TestBed.configureTestingModule({
      imports: [AccentPickerComponent],
    }).compileComponents();

    themeService = TestBed.inject(ThemeService);
    themeService.resetAccent();
    fixture = TestBed.createComponent(AccentPickerComponent);
  });

  afterEach(() => {
    localStorage.removeItem('accent_theme');
    localStorage.removeItem('accent_custom_hex');
    document.documentElement.removeAttribute('data-accent');
  });

  it('should render all accent presets in full mode and update ThemeService on click', () => {
    fixture.componentRef.setInput('mode', 'full');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const blueButton = compiled.querySelector('[data-preset="blue"]') as HTMLButtonElement;
    expect(blueButton).toBeTruthy();

    blueButton.click();
    fixture.detectChanges();

    expect(themeService.accent()).toBe('blue');
    expect(document.documentElement.getAttribute('data-accent')).toBe('blue');
  });

  it('should open popover in compact mode and select indigo preset', () => {
    fixture.componentRef.setInput('mode', 'compact');
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const trigger = compiled.querySelector('button[aria-haspopup="dialog"]') as HTMLButtonElement;
    expect(trigger).toBeTruthy();

    trigger.click();
    fixture.detectChanges();

    const indigoButton = compiled.querySelector('[data-preset="indigo"]') as HTMLButtonElement;
    expect(indigoButton).toBeTruthy();
    indigoButton.click();
    fixture.detectChanges();

    expect(themeService.accent()).toBe('indigo');
  });
});
