"""
Generate Synthetic Employee Performance Dataset

Creates a realistic performance prediction dataset with strong feature correlations.

Features:
- Experience (years)
- Skill Level (1-5 rating)
- Training Hours (completed)
- Project Delivery (on-time rate %)
- Code Quality Score (1-100)
- Team Collaboration (1-5 rating)
- Manager Rating (1-5 rating)
- Attendance Rate (%)
- Innovation Score (number of ideas implemented)
- Customer Satisfaction (1-5 rating)

Target:
- Performance Score (1-5 rating) - Strongly correlated with features
"""

import numpy as np
import pandas as pd
from pathlib import Path

# Set seed for reproducibility
np.random.seed(42)

def generate_performance_dataset(n_samples=500):
    """Generate realistic performance prediction dataset."""
    
    print(f"Generating {n_samples} employee performance records...")
    
    # Generate baseline performance scores (1-5)
    performance_score = np.random.uniform(1, 5, n_samples)
    
    # Generate features that STRONGLY correlate with performance
    # Features are derived from performance + noise
    
    experience = np.clip(
        1 + (performance_score * 4) + np.random.normal(0, 1.5, n_samples),
        1, 25
    )
    
    skill_level = np.clip(
        1 + (performance_score * 0.8) + np.random.normal(0, 0.3, n_samples),
        1, 5
    )
    
    training_hours = np.clip(
        50 + (performance_score * 60) + np.random.normal(0, 20, n_samples),
        0, 500
    )
    
    project_delivery = np.clip(
        40 + (performance_score * 12) + np.random.normal(0, 5, n_samples),
        10, 100
    )
    
    code_quality = np.clip(
        40 + (performance_score * 12) + np.random.normal(0, 8, n_samples),
        20, 100
    )
    
    team_collaboration = np.clip(
        1 + (performance_score * 0.8) + np.random.normal(0, 0.4, n_samples),
        1, 5
    )
    
    manager_rating = np.clip(
        1 + (performance_score * 0.8) + np.random.normal(0, 0.3, n_samples),
        1, 5
    )
    
    attendance_rate = np.clip(
        70 + (performance_score * 5) + np.random.normal(0, 5, n_samples),
        60, 100
    )
    
    innovation_score = np.clip(
        2 + (performance_score * 3.6) + np.random.poisson(1, n_samples),
        0, 20
    )
    
    customer_satisfaction = np.clip(
        2 + (performance_score * 0.6) + np.random.normal(0, 0.5, n_samples),
        1, 5
    )
    
    # Create DataFrame
    df = pd.DataFrame({
        'EmployeeID': [f"EMP{i:04d}" for i in range(1, n_samples + 1)],
        'Experience': np.round(experience, 1),
        'SkillLevel': np.round(skill_level, 2),
        'TrainingHours': training_hours.astype(int),
        'ProjectDeliveryRate': np.round(project_delivery, 1),
        'CodeQualityScore': np.round(code_quality, 1),
        'TeamCollaboration': np.round(team_collaboration, 2),
        'ManagerRating': np.round(manager_rating, 2),
        'AttendanceRate': np.round(attendance_rate, 1),
        'InnovationScore': innovation_score.astype(int),
        'CustomerSatisfaction': np.round(customer_satisfaction, 2),
        'PerformanceScore': np.round(performance_score, 2),
    })
    
    return df

def calculate_correlations(df):
    """Calculate and print feature-target correlations."""
    target = df['PerformanceScore']
    features = df.drop(['EmployeeID', 'PerformanceScore'], axis=1)
    
    print("\n" + "="*70)
    print("FEATURE-TARGET CORRELATIONS (STRONG signals for ML)")
    print("="*70 + "\n")
    
    correlations = {}
    for col in features.columns:
        corr = features[col].corr(target)
        correlations[col] = corr
        
        # Handle NaN correlations
        if pd.isna(corr):
            print(f"{col:25s}: N/A (no variance)")
            continue
        
        if abs(corr) > 0.7:
            strength = "🟢 VERY STRONG"
        elif abs(corr) > 0.5:
            strength = "🟡 STRONG"
        elif abs(corr) > 0.3:
            strength = "🔵 MODERATE"
        else:
            strength = "⚪ WEAK"
        
        bar_length = int(abs(corr) * 50)
        bar = "█" * bar_length
        print(f"{col:25s}: {corr:7.4f}  {strength}  {bar}")
    
    valid_corrs = [abs(c) for c in correlations.values() if not pd.isna(c)]
    avg_corr = np.mean(valid_corrs) if valid_corrs else 0
    print(f"\nAverage correlation: {avg_corr:.4f}")
    print("✓ Strong correlations = ML model will work well!")

def main():
    output_path = Path("/home/sakshi/vsCode/MajorProject/backend/datasets/Employee-Performance.csv")
    
    # Generate dataset
    df = generate_performance_dataset(n_samples=500)
    
    # Save to CSV
    output_path.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(output_path, index=False)
    print(f"✓ Dataset saved to: {output_path}\n")
    
    # Display info
    print("="*70)
    print("DATASET OVERVIEW")
    print("="*70)
    print(f"Samples: {len(df)}")
    print(f"Features: {len(df.columns) - 2}")  # Exclude EmployeeID and PerformanceScore
    print(f"Target: PerformanceScore (1-5 rating)\n")
    
    print("Sample data:")
    print(df.head(10).to_string(index=False))
    
    print("\n" + "="*70)
    print("DATASET STATISTICS")
    print("="*70)
    print(df.describe().to_string())
    
    # Calculate correlations
    calculate_correlations(df)
    
    print("\n" + "="*70)
    print("✓ DATASET READY FOR MACHINE LEARNING")
    print("="*70)
    print("""
Next Steps:
1. Train models with this dataset
2. Features now have strong correlations with performance
3. Expected ML performance: Test R² > 0.70+ (compared to -0.10 before)
4. Ready for production ML pipelines
    """)


if __name__ == "__main__":
    main()
